import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { HttpError, body, handle, ok } from "@/lib/http";
import { initiatePayment } from "@/lib/payments";
import { Booking, PAYMENT_PROVIDERS } from "@/models/user";
import { limitOrThrow, normalizePhone, rlKey } from "@/lib/security";

const Input = z.object({
  bookingId: z.string().regex(/^[a-f0-9]{24}$/i),
  provider: z.enum(PAYMENT_PROVIDERS),
  payerPhone: z.string().regex(/^\+?[0-9 ]{6,20}$/).optional(),
});

/** Start paying a booking with Bankily, Masrvi, Sedad or a card. */
export const POST = handle(async (req: Request) => {
  const u = await requireUser(req);
  const d = Input.parse(await body(req));
  // Each attempt pushes a real payment request to a phone: cap per booking, per account and per phone number
  limitOrThrow(rlKey("pay-booking", d.bookingId), 3, 60 * 60_000);
  limitOrThrow(rlKey("pay-user", u.id), 10, 24 * 3_600_000);
  if (d.payerPhone) limitOrThrow(rlKey("pay-phone", normalizePhone(d.payerPhone)), 5, 24 * 3_600_000);
  const b = await Booking.findOne({ _id: d.bookingId, user: u.id });
  if (!b) throw new HttpError(404, "Booking not found");
  if (b.payment?.status === "paid") throw new HttpError(409, "Already paid");
  if (b.status === "cancelled") throw new HttpError(409, "Booking is cancelled");
  if (d.provider !== "card" && !d.payerPhone) throw new HttpError(400, "payerPhone is required for mobile money");

  const reference = `MT-${String(b._id).slice(-8).toUpperCase()}-${Date.now().toString(36).toUpperCase()}`;
  const r = await initiatePayment(d.provider, {
    reference,
    amount: b.amount,
    currency: b.currency,
    payerPhone: d.payerPhone,
    description: `Réservation ${b.itemType} ${String(b._id)}`,
  });
  if (r.status === "failed") throw new HttpError(503, r.instructions ?? "Payment could not be started");
  b.payment = { provider: d.provider, reference, status: "pending" };
  await b.save();
  return ok({ reference, ...r });
});
