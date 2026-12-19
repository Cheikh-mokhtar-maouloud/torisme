import { SignJWT, jwtVerify } from "jose";
import { HttpError } from "./http";
import { isCrossSite, strongSecret } from "./security";

export type Role = "admin" | "editor" | "operator" | "tourist" | "guide" | "agency" | "host";
export type SessionUser = { id: string; role: Role; name: string; sv?: number; mfa?: boolean };

// "__Host-" cookies can only be set by this exact host over HTTPS: a sibling subdomain cannot plant one
export const COOKIE_NAME = process.env.NODE_ENV === "production" ? "__Host-mt_session" : "mt_session";
const STAFF: Role[] = ["admin", "editor", "operator"];
/** Least privilege: content staff never see travellers' personal data; the safety desk never edits content. */
export const CONTENT_ROLES: Role[] = ["admin", "editor"];
export const SAFETY_ROLES: Role[] = ["admin", "operator"];
// Staff sessions are short (a stolen dashboard token is worth less); tourists stay logged in on their phone
const LIFETIME = { staff: "12h", other: "30d" } as const;

// Refuses to sign or accept tokens when JWT_SECRET is missing, short, or the .env.example placeholder
const secret = () => new TextEncoder().encode(strongSecret("JWT_SECRET"));

export async function signToken(user: SessionUser) {
  return new SignJWT({ role: user.role, name: user.name, sv: user.sv ?? 0, mfa: !!user.mfa })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(STAFF.includes(user.role) ? LIFETIME.staff : LIFETIME.other)
    .sign(secret());
}

export async function verifyToken(token: string): Promise<SessionUser | null> {
  const key = secret(); // a configuration error must surface, not look like "logged out"
  try {
    const { payload } = await jwtVerify(token, key, { algorithms: ["HS256"] });
    if (typeof payload.sub !== "string") return null;
    if (payload.typ === "mfa-pending") return null; // half-finished two-factor login is not a session
    return { id: payload.sub, role: payload.role as Role, name: String(payload.name ?? ""), sv: Number(payload.sv ?? 0), mfa: payload.mfa === true };
  } catch {
    return null;
  }
}

function readToken(req: Request): { token: string | null; fromCookie: boolean } {
  const auth = req.headers.get("authorization");
  if (auth?.startsWith("Bearer ")) return { token: auth.slice(7), fromCookie: false };
  const cookie = req.headers.get("cookie") ?? "";
  const found = [...cookie.matchAll(/(?:^|;\s*)((?:__Host-)?mt_session)=([^;]*)/g)];
  // Two session cookies means one was planted (cookie tossing): trust neither
  if (found.length !== 1 || found[0][1] !== COOKIE_NAME) return { token: null, fromCookie: found.length > 0 };
  return { token: decodeURIComponent(found[0][2]), fromCookie: true };
}

/**
 * Reads the session from the Authorization header (mobile) or the cookie (dashboard), then
 * re-checks the account in the database so a deleted or demoted user loses access at once,
 * not when the 30-day token expires.
 */
export async function getUser(req: Request): Promise<SessionUser | null> {
  const { token, fromCookie } = readToken(req);
  if (!token) return null;
  // The cookie is sent by the browser automatically: never honour it on a request made by another site (CSRF)
  if (fromCookie && isCrossSite(req)) return null;
  const claims = await verifyToken(token);
  if (!claims) return null;
  const { User } = await import("@/models/user");
  const u = await User.findById(claims.id).select("role name sessionVersion").lean<{ role: Role; name: string; sessionVersion?: number }>();
  if (!u) return null;
  if ((u.sessionVersion ?? 0) !== (claims.sv ?? 0)) return null; // logged out / revoked
  return { id: claims.id, role: u.role, name: u.name, sv: u.sessionVersion ?? 0, mfa: claims.mfa };
}

export async function requireUser(req: Request) {
  const u = await getUser(req);
  if (!u) throw new HttpError(401, "Authentication required");
  return u;
}

export async function requireStaff(req: Request) {
  const u = await requireUser(req);
  if (!STAFF.includes(u.role)) throw new HttpError(403, "Staff only");
  return u;
}

export const isStaff = (u: SessionUser | null) => !!u && STAFF.includes(u.role);
export const hasRole = (u: SessionUser | null, roles: Role[]) => !!u && roles.includes(u.role);

export async function requireRole(req: Request, roles: Role[]) {
  const u = await requireUser(req);
  if (!roles.includes(u.role)) throw new HttpError(403, "Not allowed for your role");
  // When the ministry turns this on, staff must have signed in with their authenticator code
  if (process.env.STAFF_MFA_REQUIRED === "true" && STAFF.includes(u.role) && !u.mfa) {
    throw new HttpError(403, "Two-factor sign-in required: set it up at /admin/mfa");
  }
  return u;
}

/** Short-lived ticket between the password step and the authenticator-code step. */
export async function signMfaTicket(userId: string) {
  return new SignJWT({ typ: "mfa-pending" }).setProtectedHeader({ alg: "HS256" }).setSubject(userId).setIssuedAt().setExpirationTime("5m").sign(secret());
}
export async function readMfaTicket(token: string) {
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    return payload.typ === "mfa-pending" && typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}

/** Issues the session (cookie for the dashboard + token for apps). */
export async function sessionResponse(user: { _id: unknown; role: string; name: string; language?: string; sessionVersion?: number }, mfa: boolean) {
  const token = await signToken({ id: String(user._id), role: user.role as Role, name: user.name, sv: user.sessionVersion ?? 0, mfa });
  const res = Response.json({ token, user: { id: user._id, name: user.name, role: user.role, language: user.language } });
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  const maxAge = STAFF.includes(user.role as Role) ? 12 * 3600 : 30 * 86400;
  res.headers.append("Set-Cookie", `${COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`);
  return res;
}
