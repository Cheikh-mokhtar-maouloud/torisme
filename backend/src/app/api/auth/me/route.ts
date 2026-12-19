import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { HttpError, body, handle, ok } from "@/lib/http";
import { Booking, Report, Review, Trip, User } from "@/models/user";
import { verifyPassword } from "@/lib/password";
import { PHONE_RE, SAFE_NAME_RE } from "@/lib/security";

export const GET = handle(async (req: Request) => {
  const s = await requireUser(req);
  const user = await User.findById(s.id).populate("passportStamps.place", "name slug category").lean();
  if (!user) throw new HttpError(404, "User not found");
  return ok(user);
});

const Update = z.object({
  name: z.string().trim().regex(SAFE_NAME_RE).optional(),
  nationality: z.string().trim().max(60).optional(),
  language: z.enum(["ar", "fr", "en", "es", "zh"]).optional(),
  emergencyContact: z.object({ name: z.string().trim().regex(SAFE_NAME_RE), phone: z.string().trim().regex(PHONE_RE) }).optional(),
  pushToken: z.string().max(300).optional(),
});

export const PATCH = handle(async (req: Request) => {
  const s = await requireUser(req);
  const user = await User.findByIdAndUpdate(s.id, Update.parse(await body(req)), { returnDocument: "after" }).lean();
  return ok(user);
});

/**
 * Delete my account (right to erasure). Requires the password again.
 * Removed: profile, trips (phones, GPS), reviews, passport. SOS/problem reports are kept but anonymised.
 * Bookings are kept without the account link only as long as accounting law requires.
 * Staff accounts are closed by an administrator, not here.
 */
export const DELETE = handle(async (req: Request) => {
  const s = await requireUser(req);
  if (["admin", "editor", "operator"].includes(s.role)) throw new HttpError(403, "Staff accounts are closed by an administrator");
  const { password } = z.object({ password: z.string().min(1).max(200) }).parse(await body(req));
  const user = await User.findById(s.id).select("+passwordHash");
  if (!user || !(await verifyPassword(password, user.passwordHash))) throw new HttpError(401, "Wrong password");
  await Promise.all([
    Trip.deleteMany({ user: s.id }),
    Review.deleteMany({ user: s.id }),
    Report.updateMany({ user: s.id }, { $unset: { user: 1, contactPhone: 1 } }),
    Booking.updateMany({ user: s.id }, { $set: { note: "account deleted" } }),
  ]);
  await User.deleteOne({ _id: s.id });
  return ok({ deleted: true });
});
