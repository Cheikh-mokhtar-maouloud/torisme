import { COOKIE_NAME, getUser } from "@/lib/auth";
import { handle, ok } from "@/lib/http";
import { User } from "@/models/user";

/** Logs out and revokes every token of this account (stolen copies stop working too). */
export const POST = handle(async (req: Request) => {
  const u = await getUser(req);
  if (u) await User.updateOne({ _id: u.id }, { $inc: { sessionVersion: 1 } });
  const res = ok({ ok: true });
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  res.headers.append("Set-Cookie", `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`);
  return res;
});
