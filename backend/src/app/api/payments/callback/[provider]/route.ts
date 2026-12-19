import { HttpError, handle, ok } from "@/lib/http";
import { parseCallback, type ProviderId } from "@/lib/payments";
import { Booking, PAYMENT_PROVIDERS } from "@/models/user";

/** Server-to-server notification from the bank once the customer confirmed (or refused) the payment. */
export const POST = handle(async (req: Request, { params }: { params: Promise<{ provider: string }> }) => {
  const { provider } = await params;
  if (!PAYMENT_PROVIDERS.includes(provider as ProviderId)) throw new HttpError(404, "Unknown provider");
  // Signature checked inside parseCallback (HMAC of the raw body): forged notifications return null
  const r = await parseCallback(provider as ProviderId, req);
  if (!r) throw new HttpError(401, "Invalid callback");
  const b = await Booking.findOne({ "payment.reference": r.reference });
  if (!b) throw new HttpError(404, "Unknown reference");
  if (b.payment?.provider !== provider) throw new HttpError(400, "Provider mismatch");
  // Replayed or late notifications never change a settled payment
  if (["paid", "refunded", "refund_requested"].includes(b.payment?.status ?? "")) return ok({ received: true });
  // The bank must confirm the exact amount and currency that was asked: a partial or altered payment is refused
  if (r.paid && (r.amount === undefined || r.amount !== b.amount || (r.currency && r.currency !== b.currency))) {
    console.error(`payment amount mismatch for ${r.reference}: got ${r.amount} ${r.currency ?? ""}, expected ${b.amount} ${b.currency}`);
    throw new HttpError(400, "Amount mismatch");
  }
  // Paid after the tourist cancelled: keep it cancelled and flag the money for refund
  if (b.status === "cancelled") {
    b.set("payment.status", r.paid ? "refund_requested" : "failed");
    if (r.paid) b.set("payment.paidAt", new Date());
    await b.save();
    return ok({ received: true });
  }
  b.set("payment.status", r.paid ? "paid" : "failed");
  if (r.paid) {
    b.set("payment.paidAt", new Date());
    b.status = "confirmed";
  }
  await b.save();
  return ok({ received: true });
});
