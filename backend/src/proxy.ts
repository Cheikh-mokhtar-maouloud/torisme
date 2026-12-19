import { NextResponse, type NextRequest } from "next/server";
const COOKIE_NAME = process.env.NODE_ENV === "production" ? "__Host-mt_session" : "mt_session"; // keep in sync with src/lib/auth.ts

const CORS = {
  "Access-Control-Allow-Origin": process.env.CORS_ORIGIN ?? "*",
  "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, x-cron-secret",
};

/**
 * - /api/*   : CORS headers so the Expo web build and other clients can call the API.
 * - /admin/* : optimistic redirect to the login page when there is no session cookie.
 *              (Real authorization is enforced by every API route.)
 */
export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (pathname.startsWith("/api/")) {
    if (req.method === "OPTIONS") return new NextResponse(null, { status: 204, headers: CORS });
    const res = NextResponse.next();
    Object.entries(CORS).forEach(([k, v]) => res.headers.set(k, v));
    return res;
  }

  if (pathname.startsWith("/admin") && pathname !== "/admin/login" && !req.cookies.get(COOKIE_NAME)) {
    return NextResponse.redirect(new URL("/admin/login", req.url));
  }

  // Dashboard pages: only scripts carrying this request's random nonce may run (no inline-script XSS)
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const dev = process.env.NODE_ENV !== "production";
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' https: data:",
    "connect-src 'self'",
    "font-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join("; ");
  const headers = new Headers(req.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", csp);
  const res = NextResponse.next({ request: { headers } });
  res.headers.set("Content-Security-Policy", csp);
  return res;
}

export const config = { matcher: ["/api/:path*", "/admin/:path*"] };
