import { z } from "zod";
import { sessionResponse, signMfaTicket } from "@/lib/auth";
import { HttpError, body, handle } from "@/lib/http";
import { verifyPassword } from "@/lib/password";
import { PHONE_RE, addHit, clearHits, clientIp, isCrossSite, isLimited, limitOrThrow, normalizePhone, rlKey } from "@/lib/security";
import { User } from "@/models/user";

// The login is an e-mail or a phone number, nothing else
const Input = z.object({
  login: z.string().trim().max(200).refine((v) => z.string().email().safeParse(v).success || PHONE_RE.test(v), "Enter an e-mail or phone number"),
  password: z.string().min(1).max(200),
});

/** Login with email or phone. Returns a token (mobile) and sets an httpOnly cookie (admin dashboard). */
export const POST = handle(async (req: Request) => {
  // Another website must not be able to log a visitor's browser into some other account (login CSRF)
  if (isCrossSite(req)) throw new HttpError(403, "Cross-site login refused");
  const { login, password } = Input.parse(await body(req));
  // Brute-force protection counts FAILED attempts only:
  //  - per account AND address (8 / 15 min): an attacker cannot lock the real owner out from elsewhere
  //  - per account from everywhere (60 / hour): stops slow distributed guessing
  //  - per address (30 / 15 min) across accounts
  const ip = clientIp(req);
  const acct = login.toLowerCase().trim();
  const id = acct.includes("@") ? acct : normalizePhone(acct);
  const keys = { pair: rlKey("login-fail", id, ip), acct: rlKey("login-fail-acct", id), ip: rlKey("login-fail-ip", ip) };
  if (isLimited(keys.pair, 8, 15 * 60_000) || isLimited(keys.acct, 60, 60 * 60_000) || isLimited(keys.ip, 30, 15 * 60_000)) {
    throw new HttpError(429, "Too many failed attempts, try again later");
  }
  limitOrThrow(rlKey("login", ip), 60, 15 * 60_000);
  const user = await User.findOne({ $or: [{ email: acct }, { phone: normalizePhone(login) }] }).select("+passwordHash");
  const okPassword = await verifyPassword(password, user?.passwordHash);
  if (!user || !okPassword) {
    Object.values(keys).forEach(addHit);
    throw new HttpError(401, "Invalid credentials");
  }
  clearHits(keys.pair);
  // Second factor: the password alone opens nothing when the account has an authenticator
  if (user.mfaEnabled) return Response.json({ mfaRequired: true, ticket: await signMfaTicket(String(user._id)) });
  return sessionResponse(user, false);
});
