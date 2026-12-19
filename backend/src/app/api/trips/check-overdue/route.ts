import { SAFETY_ROLES, getUser, hasRole } from "@/lib/auth";
import { HttpError, handle, ok } from "@/lib/http";
import { AUTHORITY_NUMBERS, mapsLink, sendSms } from "@/lib/notify";
import { Trip } from "@/models/user";
import { safeEqual, strongSecret } from "@/lib/security";

const HOUR = 3_600_000;
// Escalation ladder after the expected return time
const CONTACT_AFTER_H = Number(process.env.TRIP_CONTACT_AFTER_HOURS ?? 2);
const AUTHORITIES_AFTER_H = Number(process.env.TRIP_AUTHORITIES_AFTER_HOURS ?? 6);

/**
 * Run every 10-15 minutes by a scheduler (cron, Vercel Cron, GitHub Actions...):
 *   curl -X POST -H "x-cron-secret: $CRON_SECRET" https://<host>/api/trips/check-overdue
 * 1. Return time passed          → SMS to the traveler ("Are you OK? Confirm arrival")
 * 2. + CONTACT_AFTER_H hours     → SMS to the emergency contact
 * 3. + AUTHORITIES_AFTER_H hours → SMS to the authorities with route and last known position
 */
export const POST = handle(async (req: Request) => {
  const secret = req.headers.get("x-cron-secret");
  let cronOk = false;
  try {
    cronOk = !!secret && safeEqual(secret, strongSecret("CRON_SECRET"));
  } catch {
    cronOk = false; // weak or missing CRON_SECRET: the scheduler is refused, staff can still run it
  }
  if (!cronOk && !hasRole(await getUser(req), SAFETY_ROLES)) throw new HttpError(401, "Unauthorized");

  const now = Date.now();
  const trips = await Trip.find({ status: { $in: ["active", "overdue"] }, expectedReturnAt: { $lt: new Date(now) } });
  const sent = { traveler: 0, contact: 0, authorities: 0 };

  for (const t of trips) {
    const late = (now - t.expectedReturnAt.getTime()) / HOUR;
    const has = (lvl: string) => t.alerts.some((a: { level?: string }) => a.level === lvl);
    const last = mapsLink(t.lastKnown?.location?.coordinates);
    const route = t.route.map((r: { name?: string }) => r.name).join(" → ");

    if (!has("traveler")) {
      await sendSms(t.travelerPhone, `Tourisme Mauritanie: votre retour était prévu. Confirmez votre arrivée dans l'application. / تأخرت عن موعد العودة، أكّد وصولك في التطبيق.`);
      t.alerts.push({ level: "traveler", at: new Date() });
      t.status = "overdue";
      sent.traveler++;
    }
    if (late >= CONTACT_AFTER_H && !has("contact")) {
      await sendSms(t.emergencyContact!.phone!, `${t.travelerName} (${t.travelerPhone}) n'a pas confirmé son retour. Itinéraire: ${route}. Dernière position: ${last}`);
      t.alerts.push({ level: "contact", at: new Date() });
      sent.contact++;
    }
    if (late >= AUTHORITIES_AFTER_H && !has("authorities")) {
      const msg = `ALERTE voyageur en retard: ${t.travelerName} (${t.people} pers., tel ${t.travelerPhone}), véhicule ${t.vehicle?.plate ?? "?"}. Itinéraire: ${route}. Dernière position: ${last}`;
      await Promise.all(AUTHORITY_NUMBERS.map((n) => sendSms(n, msg)));
      t.alerts.push({ level: "authorities", at: new Date() });
      t.status = "escalated";
      sent.authorities++;
    }
    await t.save();
  }
  return ok({ checked: trips.length, sent });
});
