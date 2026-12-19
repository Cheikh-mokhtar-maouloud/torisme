import { z } from "zod";
import { signToken } from "@/lib/auth";
import { HttpError, body, handle, ok } from "@/lib/http";
import { assertStrongPassword, hashPassword } from "@/lib/password";
import { PHONE_RE, SAFE_NAME_RE, clientIp, isCrossSite, limitOrThrow, normalizePhone, withLock } from "@/lib/security";
import { User } from "@/models/user";

const Input = z
  .object({
    name: z.string().trim().regex(SAFE_NAME_RE, "invalid name"),
    email: z.string().trim().toLowerCase().email().max(200).optional(),
    phone: z.string().trim().regex(PHONE_RE, "invalid phone").transform(normalizePhone).optional(),
    password: z.string().max(200),
    nationality: z.string().trim().max(60).optional(),
    language: z.enum(["ar", "fr", "en", "es", "zh"]).optional(),
  })
  .refine((d) => d.email || d.phone, { message: "Email or phone is required" });

// Public sign-up always creates a tourist account; staff/guide/agency/host roles are granted by the ministry.
export const POST = handle(async (req: Request) => {
  if (isCrossSite(req)) throw new HttpError(403, "Cross-site sign-up refused");
  limitOrThrow(`register:${clientIp(req)}`, 5, 60 * 60_000);
  const d = Input.parse(await body(req));
  assertStrongPassword(d.password, d);
  const ident = d.email ?? d.phone!;
  // Same e-mail/phone sent several times at once: handled one after the other, so only one account is created
  const user = await withLock(`register:${ident}`, async () => {
    const exists = await User.findOne({ $or: [d.email ? { email: d.email } : null, d.phone ? { phone: d.phone } : null].filter(Boolean) as object[] });
    if (exists) throw new HttpError(409, "Account already exists");
    return User.create({ ...d, passwordHash: await hashPassword(d.password), role: "tourist" });
  });
  const token = await signToken({ id: String(user._id), role: "tourist", name: user.name, sv: 0 });
  return ok({ token, user: { id: user._id, name: user.name, role: user.role, language: user.language } }, 201);
});
