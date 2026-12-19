import { z } from "zod";
import { SAFETY_ROLES, hasRole, requireUser } from "@/lib/auth";
import { HttpError, body, handle, ok, paging, qs } from "@/lib/http";
import { Trip } from "@/models/user";
import { PHONE_RE, SAFE_NAME_RE, limitOrThrow, normalizePhone, validLngLat, withLock } from "@/lib/security";

const point = z.object({ type: z.literal("Point").default("Point"), coordinates: z.tuple([z.number(), z.number()]).refine(validLngLat, "invalid coordinates") });
const Input = z.object({
  travelerName: z.string().trim().regex(SAFE_NAME_RE, "invalid name"),
  travelerPhone: z.string().trim().regex(PHONE_RE, "invalid phone"),
  nationality: z.string().max(60).optional(),
  people: z.number().int().min(1).max(100).default(1),
  vehicle: z.object({ description: z.string().max(80).optional(), plate: z.string().max(20).optional() }).optional(),
  guideName: z.string().trim().regex(SAFE_NAME_RE).optional(),
  emergencyContact: z.object({ name: z.string().trim().regex(SAFE_NAME_RE, "invalid name"), phone: z.string().trim().regex(PHONE_RE, "invalid phone") }),
  route: z.array(z.object({ name: z.string().trim().regex(SAFE_NAME_RE, "invalid place name"), location: point.optional() })).min(1).max(30),
  departAt: z.coerce.date(),
  expectedReturnAt: z.coerce.date(),
});

/** Register a desert trip before leaving. */
export const POST = handle(async (req: Request) => {
  const u = await requireUser(req);
  const d = Input.parse(await body(req));
  if (d.expectedReturnAt <= d.departAt) throw new HttpError(400, "Return must be after departure");
  // A trip that is already "late" when registered would fire the alerts at once: refuse it
  if (d.expectedReturnAt.getTime() < Date.now() + 30 * 60_000) throw new HttpError(400, "Expected return must be in the future");
  if (d.departAt.getTime() < Date.now() - 24 * 3_600_000) throw new HttpError(400, "Departure too far in the past");
  if (d.expectedReturnAt.getTime() - d.departAt.getTime() > 30 * 24 * 3_600_000) throw new HttpError(400, "Trips are limited to 30 days");
  limitOrThrow(`trip:${u.id}`, 5, 24 * 3_600_000);
  const trip = await withLock(`trip:${u.id}`, async () => {
    if ((await Trip.countDocuments({ user: u.id, status: { $in: ["active", "overdue", "escalated"] } })) >= 3) {
      throw new HttpError(429, "You already have 3 trips in progress");
    }
    return Trip.create({
      ...d,
      travelerPhone: normalizePhone(d.travelerPhone),
      emergencyContact: { ...d.emergencyContact, phone: normalizePhone(d.emergencyContact.phone) },
      user: u.id,
    });
  });
  return ok(trip, 201);
});

/** Tourists: their trips. Staff: all trips, ?status=active|overdue|escalated for the monitoring screen. */
export const GET = handle(async (req: Request) => {
  const u = await requireUser(req);
  const p = qs(req);
  const filter: Record<string, unknown> = hasRole(u, SAFETY_ROLES) ? {} : { user: u.id };
  if (p.get("status")) filter.status = { $in: p.get("status")!.split(",") };
  const { limit, skip, page } = paging(p);
  const [items, total] = await Promise.all([
    Trip.find(filter).sort({ expectedReturnAt: 1 }).skip(skip).limit(limit).lean(),
    Trip.countDocuments(filter),
  ]);
  return ok({ items, total, page, limit });
});
