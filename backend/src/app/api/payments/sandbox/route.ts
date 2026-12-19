import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { HttpError, body, handle, ok } from "@/lib/http";
import { isSandbox, sandboxEnabled, type ProviderId } from "@/lib/payments";
import { Booking } from "@/models/user";

/** Development only: confirm a sandbox payment as if the customer approved it in the bank app. */
export const POST = handle(async (req: Request) => {
  if (!sandboxEnabled()) throw new HttpError(404, "Not found");
  const u = await requireUser(req);
  const { reference } = z.object({ reference: z.string() }).parse(await body(req));
  const b = await Booking.findOne({ "payment.reference": reference, user: u.id });
  if (!b) throw new HttpError(404, "Unknown reference");
  if (!isSandbox(b.payment!.provider as ProviderId)) throw new HttpError(400, "Provider is live");
  b.set("payment.status", "paid");
  b.set("payment.paidAt", new Date());
  b.status = "confirmed";
  await b.save();
  return ok(b);
});
