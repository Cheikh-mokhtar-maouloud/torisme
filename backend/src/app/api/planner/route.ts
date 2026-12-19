import { z } from "zod";
import { haversineKm, ROAD_FACTOR } from "@/lib/geo";
import { HttpError, body, handle, ok } from "@/lib/http";
import { clientIp, limitOrThrow } from "@/lib/security";
import { Place } from "@/models/content";

const Input = z.object({
  placeIds: z.array(z.string().regex(/^[a-f0-9]{24}$/i)).min(1).max(30),
  start: z.object({ lat: z.number(), lng: z.number() }).optional(),
  hoursPerDay: z.number().min(3).max(14).default(9),
  avgSpeedKmh: z.number().min(20).max(110).default(55),
  visitHours: z.number().min(0.5).max(8).default(2),
});

/**
 * Personal trip planner: orders the chosen places (nearest-neighbour from the start point),
 * estimates driving distance/time and splits the visits into days.
 */
export const POST = handle(async (req: Request) => {
  limitOrThrow(`planner:${clientIp(req)}`, 30, 10 * 60_000);
  const d = Input.parse(await body(req));
  const places = await Place.find({ _id: { $in: d.placeIds }, status: "published" })
    .select("name slug category region location")
    .lean();
  if (!places.length) throw new HttpError(404, "No places found");

  const remaining = [...places];
  let cur: number[] = d.start ? [d.start.lng, d.start.lat] : remaining[0].location.coordinates;
  const ordered: { place: (typeof places)[number]; km: number; driveH: number }[] = [];
  while (remaining.length) {
    let best = 0;
    let bestKm = Infinity;
    remaining.forEach((p, i) => {
      const km = haversineKm(cur, p.location.coordinates) * ROAD_FACTOR;
      if (km < bestKm) [best, bestKm] = [i, km];
    });
    const [p] = remaining.splice(best, 1);
    ordered.push({ place: p, km: Math.round(bestKm), driveH: Math.round((bestKm / d.avgSpeedKmh) * 10) / 10 });
    cur = p.location.coordinates;
  }

  const days: { day: number; stops: typeof ordered; km: number; hours: number }[] = [];
  let day = { day: 1, stops: [] as typeof ordered, km: 0, hours: 0 };
  for (const s of ordered) {
    const need = s.driveH + d.visitHours;
    if (day.stops.length && day.hours + need > d.hoursPerDay) {
      days.push(day);
      day = { day: day.day + 1, stops: [], km: 0, hours: 0 };
    }
    day.stops.push(s);
    day.km += s.km;
    day.hours = Math.round((day.hours + need) * 10) / 10;
  }
  days.push(day);

  return ok({
    totalKm: ordered.reduce((n, s) => n + s.km, 0),
    totalDays: days.length,
    days,
    assumptions: { avgSpeedKmh: d.avgSpeedKmh, visitHours: d.visitHours, hoursPerDay: d.hoursPerDay, roadFactor: ROAD_FACTOR },
  });
});
