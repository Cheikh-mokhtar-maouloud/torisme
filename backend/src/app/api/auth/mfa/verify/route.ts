import { z } from "zod";
import { readMfaTicket, sessionResponse } from "@/lib/auth";
import { HttpError, body, handle } from "@/lib/http";
import { addHit, isCrossSite, isLimited, rlKey } from "@/lib/security";
import { verifyTotp } from "@/lib/totp";
import { User } from "@/models/user";

const Input = z.object({ ticket: z.string().max(1000), code: z.string().regex(/^\d{6}$/) });

/** Second sign-in step: the 6-digit code from the authenticator app. */
export const POST = handle(async (req: Request) => {
  if (isCrossSite(req)) throw new HttpError(403, "Cross-site login refused");
  const { ticket, code } = Input.parse(await body(req));
  const id = await readMfaTicket(ticket);
  if (!id) throw new HttpError(401, "Sign-in expired, start again");
  const k = rlKey("mfa-fail", id);
  if (isLimited(k, 5, 15 * 60_000)) throw new HttpError(429, "Too many wrong codes, try again later");
  const user = await User.findById(id).select("+mfaSecret +mfaLastStep");
  const step = user?.mfaSecret ? verifyTotp(user.mfaSecret, code, user.mfaLastStep ?? -1) : null;
  if (!user || step === null) {
    addHit(k);
    throw new HttpError(401, "Wrong code");
  }
  user.mfaLastStep = step; // the same code cannot be used twice
  await user.save();
  return sessionResponse(user, true);
});
