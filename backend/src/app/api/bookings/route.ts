import { z } from "zod";
import { SAFETY_ROLES, hasRole, requireUser } from "@/lib/auth";
import { HttpError, body, handle, ok, paging, qs } from "@/lib/http";
import { Agency, Guide, Host } from "@/models/directory";
import { Booking } from "@/models/user";
import { limitOrThrow, withLock } from "@/lib/security";

const id = z.string().regex(/^[a-f0-9]{24}$/i);
const Input = z.object({
  itemType: z.enum(["guide", "host", "tour"]),
  itemId: id,
  tourId: id.optional(),
  startDate: z.coerce.date(),
  endDate: z.coerce.date().optional(),
  guests: z.number().int().min(1).max(50).default(1),
  note: z.string().max(500).optional(),
});

const DAY = 86_400_000;
const MAX_DAYS = 60; // longest stay / guide hire that can be booked online
const MAX_AHEAD_DAYS = 730;
const MAX_PENDING = 10; // unpaid bookings one account may hold at once

/** The price is always computed on the server from the provider's published rates. */
async function price(d: z.infer<typeof Input>) {
  const days = Math.max(1, Math.ceil(((d.endDate ?? d.startDate).getTime() - d.startDate.getTime()) / DAY) || 1);
  if (d.itemType === "guide") {
    const g = await Guide.findOne({ _id: d.itemId, verified: true }).lean();
    if (!g?.dailyRate) throw new HttpError(404, "Guide not available");
    return g.dailyRate * days;
  }
  if (d.itemType === "host") {
    const h = await Host.findOne({ _id: d.itemId, verified: true }).lean();
    if (!h) throw new HttpError(404, "Host not available");
    if (d.guests > (h.capacity ?? 0)) throw new HttpError(400, "Too many guests for this host");
    return h.pricePerNight * days * d.guests;
  }
  const a = await Agency.findOne({ _id: d.itemId, verified: true }).lean();
  const tour = a?.tours?.find((t: { _id?: unknown; price?: number }) => String(t._id) === d.tourId);
  if (!tour?.price) throw new HttpError(404, "Tour not available");
  return tour.price * d.guests;
}

export const POST = handle(async (req: Request) => {
  const u = await requireUser(req);
  const d = Input.parse(await body(req));
  if (d.startDate.getTime() < Date.now() - DAY) throw new HttpError(400, "Start date is in the past");
  if (d.startDate.getTime() > Date.now() + MAX_AHEAD_DAYS * DAY) throw new HttpError(400, "Start date too far ahead");
  if (d.endDate && (d.endDate < d.startDate || d.endDate.getTime() - d.startDate.getTime() > MAX_DAYS * DAY)) {
    throw new HttpError(400, `Bookings are limited to ${MAX_DAYS} days`);
  }
  limitOrThrow(`booking:${u.id}`, 20, DAY);
  const amount = await price(d);
  if (!(amount > 0) || !Number.isFinite(amount)) throw new HttpError(400, "This offer has no valid price");
  // One booking at a time per account: simultaneous requests cannot slip past the unpaid limit
  const booking = await withLock(`booking:${u.id}`, async () => {
    if ((await Booking.countDocuments({ user: u.id, status: "pending" })) >= MAX_PENDING) {
      throw new HttpError(429, "Too many unpaid bookings: pay or cancel some first");
    }
    return Booking.create({ ...d, user: u.id, amount, currency: "MRU" });
  });
  return ok(booking, 201);
});

/** Tourists see their own bookings; staff see all (?status=, ?itemType=). */
export const GET = handle(async (req: Request) => {
  const u = await requireUser(req);
  const p = qs(req);
  const filter: Record<string, unknown> = hasRole(u, SAFETY_ROLES) ? {} : { user: u.id };
  if (p.get("status")) filter.status = p.get("status");
  if (p.get("itemType")) filter.itemType = p.get("itemType");
  const { limit, skip, page } = paging(p);
  const [items, total] = await Promise.all([
    Booking.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate("user", "name phone email").lean(),
    Booking.countDocuments(filter),
  ]);
  return ok({ items, total, page, limit });
});
