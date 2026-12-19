import { z } from "zod";
import { SAFETY_ROLES, getUser, requireRole } from "@/lib/auth";
import { body, handle, ok, paging, qs } from "@/lib/http";
import { AUTHORITY_NUMBERS, mapsLink, sendSms } from "@/lib/notify";
import { cleanText, clientIp, limitOrThrow, rateLimit, validLngLat } from "@/lib/security";
import { User, Report } from "@/models/user";
import "@/models/content"; // registers Place, needed by populate("place")

const Input = z.object({
  type: z.enum(["sos", "road_closed", "site_maintenance", "safety", "satisfaction", "other"]),
  message: z.string().max(1000).transform(cleanText).optional(),
  rating: z.number().int().min(1).max(5).optional(),
  region: z.string().optional(),
  place: z.string().regex(/^[a-f0-9]{24}$/i).optional(),
  location: z.object({ type: z.literal("Point").default("Point"), coordinates: z.tuple([z.number(), z.number()]).refine(validLngLat, "invalid coordinates") }).optional(),
  contactPhone: z.string().max(30).optional(),
});

/**
 * Anyone can send a report: problem, satisfaction survey, or SOS.
 * An SOS is relayed immediately to the user's emergency contact and to the authorities' numbers.
 */
export const POST = handle(async (req: Request) => {
  const u = await getUser(req);
  const d = Input.parse(await body(req));
  const who = u ? `u:${u.id}` : `ip:${clientIp(req)}`;
  // Every SOS is stored; SMS relays are capped so a script cannot flood the authorities' phones
  limitOrThrow(`report:${who}`, 30, 60 * 60_000);
  const report = await Report.create({ ...d, user: u?.id });
  // Anonymous SOS relays also share one national cap, so address-rotating scripts cannot flood the authorities
  const relay = d.type === "sos" && rateLimit(`sos-sms:${who}`, u ? 5 : 2, 60 * 60_000) && (u ? true : rateLimit("sos-sms:anonymous", 30, 60 * 60_000));

  if (relay) {
    const who = u ? await User.findById(u.id).lean() : null;
    const text = `SOS ${who?.name ?? "Visiteur"} ${d.contactPhone ?? who?.phone ?? ""} — ${mapsLink(d.location?.coordinates)} ${d.message ?? ""}`;
    const targets = [who?.emergencyContact?.phone, ...AUTHORITY_NUMBERS].filter(Boolean) as string[];
    await Promise.all(targets.map((t) => sendSms(t, text)));
  }
  return ok({ id: report._id, status: report.status }, 201);
});

/** Staff: list reports, filter by ?type= and ?status=. */
export const GET = handle(async (req: Request) => {
  await requireRole(req, SAFETY_ROLES);
  const p = qs(req);
  const filter: Record<string, unknown> = {};
  if (p.get("type")) filter.type = p.get("type");
  if (p.get("status")) filter.status = p.get("status");
  const { limit, skip, page } = paging(p);
  const [items, total] = await Promise.all([
    Report.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate("place", "name").lean(),
    Report.countDocuments(filter),
  ]);
  return ok({ items, total, page, limit });
});
