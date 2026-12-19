import { z } from "zod";
import { SAFETY_ROLES, hasRole, requireUser } from "@/lib/auth";
import { HttpError, body, handle, ok, type IdCtx } from "@/lib/http";
import { Trip } from "@/models/user";
import { audit } from "@/lib/audit";
import { validLngLat } from "@/lib/security";

async function load(req: Request, params: IdCtx["params"]) {
  const u = await requireUser(req);
  const { id } = await params;
  const trip = await Trip.findById(id);
  if (!trip || (!hasRole(u, SAFETY_ROLES) && String(trip.user) !== u.id)) throw new HttpError(404, "Not found");
  return { u, trip };
}

export const GET = handle(async (req: Request, { params }: IdCtx) => ok((await load(req, params)).trip));

const Input = z.object({
  action: z.enum(["checkin", "complete", "cancel", "extend"]),
  coordinates: z.tuple([z.number(), z.number()]).refine(validLngLat, "invalid coordinates").optional(),
  note: z.string().max(300).optional(),
  expectedReturnAt: z.coerce.date().optional(),
});

/**
 * checkin  — send current position (also works as "I'm fine")
 * complete — "I arrived safely": closes the trip and stops escalation
 * extend   — push back the expected return time
 */
export const PATCH = handle(async (req: Request, { params }: IdCtx) => {
  const { u, trip } = await load(req, params);
  const d = Input.parse(await body(req));
  // A staff member closing or changing someone else's trip (e.g. silencing an alert) is always recorded
  if (hasRole(u, SAFETY_ROLES) && String(trip.user) !== u.id) await audit(req, u, "status", "Trip", trip._id, [d.action]);
  const now = new Date();
  const location = d.coordinates ? { type: "Point" as const, coordinates: d.coordinates } : undefined;

  if (location) trip.lastKnown = { location, at: now };
  // Once the authorities have been alerted, the traveller's phone (perhaps lost or taken) cannot close the
  // rescue: "I'm safe" is recorded and the safety desk is told, but only staff close the case.
  if (trip.status === "escalated" && !hasRole(u, SAFETY_ROLES)) {
    if (d.action === "complete" || d.action === "checkin") {
      trip.selfReportedSafeAt = now;
      trip.checkIns.push({ location, at: now, note: "self-reported safe" });
      await trip.save();
      const { AUTHORITY_NUMBERS, sendSms, mapsLink } = await import("@/lib/notify");
      await Promise.all(AUTHORITY_NUMBERS.map((n) => sendSms(n, `Voyageur ${trip.travelerName}: "je suis en sécurité" depuis l'application. A confirmer par appel avant de clore. Position: ${mapsLink(location?.coordinates)}`)));
      return ok(trip);
    }
    throw new HttpError(409, "Your trip is being handled by the safety desk: call them to change it");
  }
  if (d.action === "checkin") trip.checkIns.push({ location, at: now, note: d.note });
  if (d.action === "complete") Object.assign(trip, { status: "completed", completedAt: now });
  if (d.action === "cancel") trip.status = "cancelled";
  if (d.action === "extend") {
    if (!d.expectedReturnAt || d.expectedReturnAt <= now) throw new HttpError(400, "New return time required");
    if (d.expectedReturnAt.getTime() - now.getTime() > 7 * 24 * 3_600_000) throw new HttpError(400, "Extend by 7 days at most");
    trip.expectedReturnAt = d.expectedReturnAt;
    if (trip.status === "overdue") trip.status = "active";
  }
  await trip.save();
  return ok(trip);
});
