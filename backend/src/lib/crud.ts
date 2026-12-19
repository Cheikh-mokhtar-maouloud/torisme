import type { Model, PopulateOptions } from "mongoose";
import { CONTENT_ROLES, getUser, isStaff, requireRole, type SessionUser } from "./auth";
import { HttpError, body, handle, ok, paging, qs, type IdCtx } from "./http";
import { audit } from "./audit";
import { stripOperators, validLngLat } from "./security";

type Filter = Record<string, unknown>;

export type CrudOptions = {
  /** Query-string keys that map directly to equality filters, e.g. ["category", "region"]. */
  filters?: string[];
  /** Filter applied for non-staff readers (e.g. only published content). */
  publicFilter?: Filter;
  /** Name of the GeoJSON field used for ?lat=&lng=&radiusKm= searches. */
  geoField?: string;
  /** Default sort. */
  sort?: Record<string, 1 | -1>;
  populate?: string;
  /** Extra filter built from the query string. */
  customFilter?: (p: URLSearchParams, user: SessionUser | null) => Filter;
  /** Model has a MongoDB text index, so ?q= is allowed. */
  text?: boolean;
  /** Fields never shown to the public (e.g. "-payout -user"): bank details, internal links. */
  hide?: string;
  /** Fields only an ADMIN may set or change (e.g. payout accounts): an editor gets 403. */
  adminOnly?: string[];
  /** Applied to every document returned to the public (e.g. blur a family's location). */
  publicTransform?: (doc: any) => any;
};

function checkAdminOnly(user: SessionUser, body: Record<string, unknown>, fields: string[] = []) {
  const touched = fields.filter((f) => f in body);
  if (touched.length && user.role !== "admin") throw new HttpError(403, `Only an administrator can change: ${touched.join(", ")}`);
}

/** Linked records (a place inside an event or itinerary) are only shown to the public when published. */
const publicPopulate = (path: string, user: SessionUser | null): PopulateOptions =>
  isStaff(user) ? { path } : { path, match: { status: { $nin: ["draft", "cancelled"] } } };

/** GET (list with filters, text search, geo search) + POST (staff create). */
export function collection(M: Model<any>, o: CrudOptions = {}) {
  const GET = handle(async (req: Request) => {
    const p = qs(req);
    const user = await getUser(req);
    const filter: Filter = { ...(isStaff(user) && p.get("all") === "1" ? {} : o.publicFilter ?? {}) };

    for (const k of o.filters ?? []) {
      const v = p.get(k);
      if (v) filter[k] = v.includes(",") ? { $in: v.split(",") } : v;
    }
    Object.assign(filter, o.customFilter?.(p, user) ?? {});
    // The public filter is applied LAST so a query string like ?verified=false cannot override it
    const staffAll = isStaff(user) && p.get("all") === "1";
    if (!staffAll) Object.assign(filter, o.publicFilter ?? {});

    const q = p.get("q");
    if (q && q.length > 100) throw new HttpError(400, "Search text too long");
    if (q && o.text) filter.$text = { $search: q };

    const lat = Number(p.get("lat"));
    const lng = Number(p.get("lng"));
    if ((p.has("lat") || p.has("lng")) && !validLngLat([lng, lat])) throw new HttpError(400, "Invalid coordinates");
    const useGeo = o.geoField && p.has("lat") && p.has("lng") && !Number.isNaN(lat) && !Number.isNaN(lng);
    if (useGeo) {
      const radiusKm = Math.min(Math.max(Number(p.get("radiusKm")) || 100, 1), 1000);
      filter[o.geoField!] = {
        $near: { $geometry: { type: "Point", coordinates: [lng, lat] }, $maxDistance: radiusKm * 1000 },
      };
    }

    const { limit, skip, page } = paging(p);
    let query = M.find(filter).skip(skip).limit(limit);
    if (!isStaff(user) && o.hide) query = query.select(o.hide);
    if (!useGeo && !(q && o.text)) query = query.sort(o.sort ?? { createdAt: -1 });
    if (o.populate) query = query.populate(publicPopulate(o.populate, user));
    // $near cannot be combined with countDocuments, so the total is skipped for geo queries
    const [items, total] = await Promise.all([
      query.lean(),
      useGeo ? Promise.resolve(undefined) : M.countDocuments(filter),
    ]);
    const out = !isStaff(user) && o.publicTransform ? (items as any[]).map(o.publicTransform) : items;
    return ok({ items: out, total, page, limit });
  });

  const POST = handle(async (req: Request) => {
    const user = await requireRole(req, CONTENT_ROLES);
    const data = stripOperators(await body<Record<string, unknown>>(req));
    checkAdminOnly(user, data, o.adminOnly);
    const doc = await M.create(data);
    await audit(req, user, "create", M.modelName, doc._id, Object.keys(data));
    return ok(doc, 201);
  });

  return { GET, POST };
}

/** GET one (public) + PATCH / DELETE (staff). */
export function item(M: Model<any>, o: { populate?: string; publicFilter?: Filter; hide?: string; adminOnly?: string[]; publicTransform?: (doc: any) => any } = {}) {
  const GET = handle(async (req: Request, { params }: IdCtx) => {
    const { id } = await params;
    const user = await getUser(req);
    const byId = /^[a-f0-9]{24}$/i.test(id) ? { _id: id } : { slug: id };
    const filter = { ...byId, ...(isStaff(user) ? {} : o.publicFilter ?? {}) };
    let q = M.findOne(filter);
    if (!isStaff(user) && o.hide) q = q.select(o.hide);
    if (o.populate) q = q.populate(publicPopulate(o.populate, user));
    const doc = await q.lean();
    if (!doc) throw new HttpError(404, "Not found");
    return ok(!isStaff(user) && o.publicTransform ? o.publicTransform(doc) : doc);
  });

  const PATCH = handle(async (req: Request, { params }: IdCtx) => {
    const user = await requireRole(req, CONTENT_ROLES);
    const { id } = await params;
    const data = stripOperators(await body<Record<string, unknown>>(req));
    if (o.adminOnly?.length && user.role !== "admin") {
      // The dashboard form sends every field: unchanged admin-only values are simply ignored
      const current = await M.findById(id).lean<Record<string, unknown>>();
      for (const f of o.adminOnly) {
        if (f in data && JSON.stringify(data[f] ?? null) === JSON.stringify(current?.[f] ?? null)) delete data[f];
      }
    }
    checkAdminOnly(user, data, o.adminOnly);
    const doc = await M.findByIdAndUpdate(id, data, { returnDocument: "after", runValidators: true });
    if (!doc) throw new HttpError(404, "Not found");
    await audit(req, user, "update", M.modelName, id, Object.keys(data));
    return ok(doc);
  });

  const DELETE = handle(async (req: Request, { params }: IdCtx) => {
    const user = await requireRole(req, CONTENT_ROLES);
    const { id } = await params;
    const doc = await M.findByIdAndDelete(id);
    if (!doc) throw new HttpError(404, "Not found");
    await audit(req, user, "delete", M.modelName, id);
    return ok({ deleted: true });
  });

  return { GET, PATCH, DELETE };
}
