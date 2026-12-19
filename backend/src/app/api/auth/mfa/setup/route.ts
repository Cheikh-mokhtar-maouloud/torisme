import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { HttpError, body, handle, ok } from "@/lib/http";
import { newTotpSecret, otpauthUrl, verifyTotp } from "@/lib/totp";
import { User } from "@/models/user";

/** Step 1: create a secret to add to the authenticator app (shown once). */
export const GET = handle(async (req: Request) => {
  const u = await requireUser(req);
  const user = await User.findById(u.id);
  if (!user) throw new HttpError(404, "Not found");
  const secret = newTotpSecret();
  user.mfaPendingSecret = secret;
  await user.save();
  return ok({ secret, otpauth: otpauthUrl(secret, user.email ?? user.phone ?? user.name), enabled: user.mfaEnabled });
});

/** Step 2: confirm with a first code; from now on every sign-in asks for a code. */
export const POST = handle(async (req: Request) => {
  const u = await requireUser(req);
  const { code } = z.object({ code: z.string().regex(/^\d{6}$/) }).parse(await body(req));
  const user = await User.findById(u.id).select("+mfaPendingSecret");
  const step = user?.mfaPendingSecret ? verifyTotp(user.mfaPendingSecret, code) : null;
  if (!user || step === null) throw new HttpError(400, "Wrong code: check the time on your phone and try again");
  user.mfaSecret = user.mfaPendingSecret;
  user.mfaPendingSecret = undefined;
  user.mfaLastStep = step;
  user.mfaEnabled = true;
  user.sessionVersion = (user.sessionVersion ?? 0) + 1; // sign out sessions opened without the code
  await user.save();
  return ok({ enabled: true });
});
