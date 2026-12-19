import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { haversineKm } from "@/lib/geo";
import { HttpError, body, handle, ok } from "@/lib/http";
import { withLock } from "@/lib/security";
import { Place } from "@/models/content";
import { Analytics, User } from "@/models/user";

const Input = z.object({ placeId: z.string().regex(/^[a-f0-9]{24}$/i), lat: z.number(), lng: z.number() });
const MAX_KM = 3;
// GPS can be faked from home: stamps that imply travelling faster than this (km/h) are refused
const MAX_SPEED_KMH = 120;
const MAX_STAMPS_PER_DAY = 6;

/** Digital passport: stamp a place when the visitor is physically there (GPS within 3 km). */
export const POST = handle(async (req: Request) => {
  const u = await requireUser(req);
  const d = Input.parse(await body(req));
  const place = await Place.findById(d.placeId).lean();
  if (!place) throw new HttpError(404, "Place not found");
  const km = haversineKm([d.lng, d.lat], place.location.coordinates);
  if (km > MAX_KM) throw new HttpError(400, `Too far from the site (${Math.round(km)} km)`);

  // Stamps of one account are processed one at a time, so simultaneous requests all see the latest stamp
  return withLock(`passport:${u.id}`, async () => {
  const user = await User.findById(u.id);
  if (!user) throw new HttpError(404, "User not found");
  const already = user.passportStamps.some((s: { place?: unknown }) => String(s.place) === d.placeId);
  if (!already) {
    const stamps = user.passportStamps as unknown as { place: unknown; at: Date }[];
    const today = stamps.filter((s) => Date.now() - new Date(s.at).getTime() < 24 * 3_600_000).length;
    if (today >= MAX_STAMPS_PER_DAY) throw new HttpError(429, "Daily stamp limit reached");
    const last = stamps[stamps.length - 1];
    if (last) {
      const prev = await Place.findById(last.place).select("location").lean<{ location: { coordinates: number[] } }>();
      if (prev) {
        const km = haversineKm(prev.location.coordinates, place.location.coordinates);
        const hours = Math.max((Date.now() - new Date(last.at).getTime()) / 3_600_000, 1 / 60);
        if (km / hours > MAX_SPEED_KMH) throw new HttpError(400, "Stamp refused: impossible travel time since your last stamp");
      }
    }
    user.passportStamps.push({ place: place._id, at: new Date() });
    await user.save();
    await Analytics.create({ type: "visit", targetType: "place", targetId: place._id, nationality: user.nationality, region: place.region });
  }
  return ok({ stamped: !already, total: user.passportStamps.length });
  });
});
