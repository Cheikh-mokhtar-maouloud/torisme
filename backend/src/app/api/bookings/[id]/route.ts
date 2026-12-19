import { z } from "zod";
import { SAFETY_ROLES, hasRole, requireUser } from "@/lib/auth";
import { HttpError, body, handle, ok, type IdCtx } from "@/lib/http";
import { Booking } from "@/models/user";
import { audit } from "@/lib/audit";

export const GET = handle(async (req: Request, { params }: IdCtx) => {
  const u = await requireUser(req);
  const { id } = await params;
  const b = await Booking.findById(id).lean();
  if (!b || (!hasRole(u, SAFETY_ROLES) && String(b.user) !== u.id)) throw new HttpError(404, "Not found");
  return ok(b);
});

const Input = z.object({ status: z.enum(["pending", "confirmed", "cancelled", "completed"]) });

/** Tourists may only cancel their own booking; staff may set any status. */
export const PATCH = handle(async (req: Request, { params }: IdCtx) => {
  const u = await requireUser(req);
  const { id } = await params;
  const { status } = Input.parse(await body(req));
  const b = await Booking.findById(id);
  if (!b || (!hasRole(u, SAFETY_ROLES) && String(b.user) !== u.id)) throw new HttpError(404, "Not found");
  if (!hasRole(u, SAFETY_ROLES)) {
    if (status !== "cancelled") throw new HttpError(403, "You can only cancel");
    // Completed or cancelled bookings are history; a confirmed one can be cancelled until 24 h before it starts
    if (b.status === "completed" || b.status === "cancelled") throw new HttpError(409, "This booking can no longer be cancelled");
    if (b.status === "confirmed" && b.startDate.getTime() - Date.now() < 24 * 3_600_000) {
      throw new HttpError(409, "Too late to cancel online: contact the provider");
    }
    if (b.payment?.status === "paid") b.set("payment.status", "refund_requested");
  } else {
    await audit(req, u, "status", "Booking", id, [status]);
  }
  b.status = status;
  await b.save();
  return ok(b);
});
