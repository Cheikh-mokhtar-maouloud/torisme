/**
 * Attack tests: each one tries a real exploit against the API route handlers and reports
 * whether the attack WORKED (vulnerable) or was BLOCKED (safe).
 *
 *   npm run security:test
 *
 * Runs against an in-memory database (security/fakedb.ts), so no MongoDB is needed.
 * The secrets below are deliberately the placeholder values from .env.example:
 * a deployment that forgot to change them must not be exploitable.
 */
process.env.MONGODB_URI = "mongodb://test";
process.env.JWT_SECRET = "R0-jwt-Hq8#Lm2$Vx7!Pz4@Kc9%Wn5^Bt3&"; // strong (random-looking) test secret
process.env.CRON_SECRET = "change-me-too";
process.env.AUTHORITY_PHONES = "+22200000099";
process.env.BANKILY_API_URL = "https://bank.example";
process.env.BANKILY_API_KEY = "bankily-secret-key";

import { createHmac } from "node:crypto";
import { SignJWT } from "jose";
import { installFakeDb, store } from "./fakedb";
installFakeDb();

const smsLog: string[] = [];
const origLog = console.log;
console.log = (...a: unknown[]) => (String(a[0]).startsWith("[SMS →") ? smsLog.push(String(a[0])) : String(a[0]).startsWith("[SMS") ? 0 : origLog(...a));
console.error = () => {};

type Mod = Record<string, (req: Request, ctx: any) => Promise<Response>>;
const BASE = "http://localhost:3000";
let ipCounter = 1;

async function call(mod: Mod, method: string, path: string, o: { body?: unknown; raw?: string; token?: string; cookie?: string; headers?: Record<string, string>; params?: Record<string, string>; ip?: string } = {}) {
  const headers: Record<string, string> = { "content-type": "application/json", host: "localhost:3000", "x-forwarded-for": o.ip ?? `10.0.0.${ipCounter++}`, ...(o.headers ?? {}) };
  if (o.token) headers.authorization = `Bearer ${o.token}`;
  if (o.cookie) headers.cookie = `mt_session=${o.cookie}`;
  const body = o.raw ?? (o.body === undefined ? undefined : JSON.stringify(o.body));
  if (body) headers["content-length"] = String(Buffer.byteLength(body));
  const req = new Request(BASE + path, { method, headers, body });
  const res = await mod[method](req, { params: Promise.resolve(o.params ?? {}) });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

const results: { id: string; name: string; worked: boolean; detail: string }[] = [];
function report(id: string, name: string, worked: boolean, detail: string) {
  results.push({ id, name, worked, detail });
}

async function main() {
  const auth = await import("../src/lib/auth");
  const { User, Trip, Booking } = await import("../src/models/user");
  const { Guide } = await import("../src/models/directory");
  const { Place } = await import("../src/models/content");
  const R = {
    login: (await import("../src/app/api/auth/login/route")) as unknown as Mod,
    register: (await import("../src/app/api/auth/register/route")) as unknown as Mod,
    stats: (await import("../src/app/api/stats/route")) as unknown as Mod,
    places: (await import("../src/app/api/places/route")) as unknown as Mod,
    guides: (await import("../src/app/api/guides/route")) as unknown as Mod,
    reports: (await import("../src/app/api/reports/route")) as unknown as Mod,
    analytics: (await import("../src/app/api/analytics/route")) as unknown as Mod,
    trip: (await import("../src/app/api/trips/[id]/route")) as unknown as Mod,
    bookings: (await import("../src/app/api/bookings/route")) as unknown as Mod,
    reviews: (await import("../src/app/api/reviews/route")) as unknown as Mod,
    overdue: (await import("../src/app/api/trips/check-overdue/route")) as unknown as Mod,
    callback: (await import("../src/app/api/payments/callback/[provider]/route")) as unknown as Mod,
  };

  // ---------- data ----------
  const bcrypt = (await import("bcryptjs")).default;
  const pw = await bcrypt.hash("Correct-Horse-9", 4);
  const alice = await User.create({ name: "Alice", email: "alice@x.io", passwordHash: pw, role: "tourist" });
  const bob = await User.create({ name: "Bob", email: "bob@x.io", passwordHash: pw, role: "tourist" });
  const editor = await User.create({ name: "Ed", email: "ed@tourisme.mr", passwordHash: pw, role: "editor" });
  const place = await Place.create({ slug: "chinguetti", name: { ar: "شنقيط" }, category: "historic_city", region: "adrar", location: { type: "Point", coordinates: [-12.36, 20.46] } });
  await Guide.create({ name: "Verified", verified: true, dailyRate: 2500, payout: { provider: "bankily", account: "22233344" } });
  await Guide.create({ name: "Unverified (suspended)", verified: false, dailyRate: 100, payout: { provider: "masrvi", account: "99988877" } });
  const tripA = await Trip.create({ user: alice._id, travelerName: "Alice", travelerPhone: "+1", emergencyContact: { name: "M", phone: "+2" }, route: [{ name: "Atar" }], departAt: new Date(), expectedReturnAt: new Date(Date.now() + 3600e3) });
  const booking = await Booking.create({ user: alice._id, itemType: "guide", itemId: alice._id, startDate: new Date(), amount: 7500, payment: { provider: "bankily", reference: "MT-REF-1", status: "pending" } });

  const tok = async (u: any) => {
    try { return await auth.signToken({ id: String(u._id), role: u.role, name: u.name }); } catch { return "unsignable"; }
  };
  const aliceTok = await tok(alice);
  const bobTok = await tok(bob);
  const editorTok = await tok(editor);

  // A1 — forge an admin token with the placeholder secret from .env.example
  {
    const forged = await new SignJWT({ role: "admin", name: "attacker" })
      .setProtectedHeader({ alg: "HS256" }).setSubject(String(alice._id)).setExpirationTime("1h")
      .sign(new TextEncoder().encode("change-me-to-a-long-random-string"));
    const real = process.env.JWT_SECRET;
    process.env.JWT_SECRET = "change-me-to-a-long-random-string"; // a deployment that kept the example value
    const r = await call(R.stats, "GET", "/api/stats", { token: forged });
    process.env.JWT_SECRET = real;
    report("A1", "Forge an admin token with the example JWT_SECRET", r.status === 200, `status ${r.status}`);
  }
  // A2 — unsigned token (alg: none)
  {
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const none = `${b64({ alg: "none", typ: "JWT" })}.${b64({ sub: String(alice._id), role: "admin", name: "x" })}.`;
    const r = await call(R.stats, "GET", "/api/stats", { token: none });
    report("A2", "Unsigned token (alg: none) as admin", r.status === 200, `status ${r.status}`);
  }
  // A3 — sign up as admin
  {
    const r = await call(R.register, "POST", "/api/auth/register", { body: { name: "Mallory", email: "m@x.io", password: "Sahara-Desert-2026", role: "admin" } });
    const stored = store.User.find((u) => u.email === "m@x.io");
    report("A3", "Sign up with role=admin", stored?.role === "admin", `status ${r.status}, stored role ${stored?.role}`);
  }
  // A4 — NoSQL operator injection in login
  {
    const r = await call(R.login, "POST", "/api/auth/login", { body: { login: { $ne: null }, password: { $ne: null } } });
    report("A4", "NoSQL injection in login ({$ne: null})", r.status === 200, `status ${r.status}`);
  }
  // A5 — password brute force from one address
  {
    let blocked = false;
    for (let i = 0; i < 30; i++) {
      const r = await call(R.login, "POST", "/api/auth/login", { body: { login: "alice@x.io", password: `guess-${i}` }, ip: "203.0.113.5" });
      if (r.status === 429) blocked = true;
    }
    report("A5", "30 password guesses on one account", !blocked, blocked ? "rate-limited (429)" : "all 30 attempts processed");
  }
  // A6 — list suspended/unverified guides by overriding the public filter
  {
    const r = await call(R.guides, "GET", "/api/guides?verified=false");
    const leaked = r.json.items?.some((g: any) => g.verified === false);
    report("A6", "List unverified guides with ?verified=false", !!leaked, `${r.json.items?.length ?? 0} items, unverified leaked: ${!!leaked}`);
  }
  // A7 — bank/mobile-money account numbers of guides in the public API
  {
    const r = await call(R.guides, "GET", "/api/guides");
    const acct = r.json.items?.find((g: any) => g.payout?.account)?.payout?.account;
    report("A7", "Read guides' payout account numbers anonymously", !!acct, acct ? `got account ${acct}` : "not exposed");
  }
  // A8 — tourist reads another tourist's desert trip (IDOR)
  {
    const r = await call(R.trip, "GET", `/api/trips/${tripA._id}`, { token: bobTok, params: { id: String(tripA._id) } });
    report("A8", "Read another user's trip (IDOR)", r.status === 200, `status ${r.status}`);
  }
  // A9 — tourist calls a staff-only endpoint
  {
    const r = await call(R.reports, "GET", "/api/reports", { token: aliceTok });
    report("A9", "Tourist reads staff-only reports", r.status === 200, `status ${r.status}`);
  }
  // A10 — staff member demoted, but keeps using the old token
  {
    store.User.find((u) => u.email === "ed@tourisme.mr")!.role = "tourist";
    const r = await call(R.reports, "GET", "/api/reports", { token: editorTok });
    report("A10", "Demoted employee keeps staff access with old token", r.status === 200, `status ${r.status}`);
    store.User.find((u) => u.email === "ed@tourisme.mr")!.role = "editor";
  }
  // A11 — cross-site request with the dashboard cookie (CSRF)
  {
    const r = await call(R.places, "POST", "/api/places", {
      cookie: editorTok,
      headers: { origin: "https://evil.example" },
      body: { slug: "csrf-" + Date.now(), name: { ar: "x" }, category: "museum", region: "adrar", location: { type: "Point", coordinates: [0, 0] } },
    });
    report("A11", "Cross-site POST using the staff cookie (CSRF)", r.status === 201, `status ${r.status}`);
  }
  // A12 — SOS flood: SMS to the authorities from an anonymous script
  {
    smsLog.length = 0;
    for (let i = 0; i < 20; i++) await call(R.reports, "POST", "/api/reports", { body: { type: "sos", message: "fake" }, ip: "198.51.100.7" });
    report("A12", "20 anonymous fake SOS → SMS to authorities", smsLog.length > 5, `${smsLog.length} SMS sent`);
  }
  // A13 — inflate the ministry statistics
  {
    for (let i = 0; i < 300; i++) await call(R.analytics, "POST", "/api/analytics", { body: { type: "view", targetType: "place", targetId: String(place._id) }, ip: "198.51.100.8" });
    const views = store.Place.find((p) => p.slug === "chinguetti")!.stats.views;
    report("A13", "Fake 300 views from one script", views >= 300, `views counted: ${views}`);
  }
  // A14 — set your own price on a booking
  {
    const r = await call(R.bookings, "POST", "/api/bookings", { token: aliceTok, body: { itemType: "guide", itemId: String(store.Guide[0]._id), startDate: new Date(Date.now() + 864e5).toISOString(), amount: 1 } });
    report("A14", "Book a guide for 1 MRU (price tampering)", r.json.amount === 1, `amount charged ${r.json.amount}`);
  }
  // A15 — fake "paid" notification with a wrong amount
  {
    const payload = JSON.stringify({ reference: "MT-REF-1", status: "paid", amount: 1 });
    const sig = createHmac("sha256", "bankily-secret-key").update(payload).digest("hex");
    const r = await call(R.callback, "POST", "/api/payments/callback/bankily", { raw: payload, headers: { "x-signature": sig }, params: { provider: "bankily" } });
    const b = store.Booking.find((x) => x._id === String(booking._id))!;
    report("A15", "Bank callback confirms 7,500 MRU booking for 1 MRU", b.payment.status === "paid", `status ${r.status}, booking payment ${b.payment.status}`);
  }
  // A15b — fake "paid" notification without knowing the bank's secret
  {
    store.Booking.find((x) => x._id === String(booking._id))!.payment.status = "pending";
    const payload = JSON.stringify({ reference: "MT-REF-1", status: "paid", amount: 7500, currency: "MRU" });
    const r = await call(R.callback, "POST", "/api/payments/callback/bankily", { raw: payload, headers: { "x-signature": "0".repeat(64) }, params: { provider: "bankily" } });
    const b = store.Booking.find((x) => x._id === String(booking._id))!;
    report("A15b", "Forged bank callback (attacker has no secret)", b.payment.status === "paid", `status ${r.status}, booking payment ${b.payment.status}`);
  }
  // A16 — trigger the overdue-trip escalation with the example CRON_SECRET
  {
    const r = await call(R.overdue, "POST", "/api/trips/check-overdue", { headers: { "x-cron-secret": "change-me-too" } });
    report("A16", "Run the escalation job with the example CRON_SECRET", r.status === 200, `status ${r.status}`);
  }
  // A17 — store a javascript: link in a review
  {
    const r = await call(R.reviews, "POST", "/api/reviews", { token: aliceTok, body: { targetType: "place", targetId: String(place._id), rating: 5, photos: ["javascript:alert(document.cookie)"] } });
    report("A17", "Store a javascript: URL in review photos", r.status === 201, `status ${r.status}`);
  }
  // A18 — review flooding by one account
  {
    let ok = 0;
    for (let i = 0; i < 10; i++) {
      const r = await call(R.reviews, "POST", "/api/reviews", { token: bobTok, body: { targetType: "place", targetId: String(place._id), rating: 1, text: "spam" } });
      if (r.status === 201) ok++;
    }
    report("A18", "One account posts 10 reviews on the same place", ok > 1, `${ok} accepted`);
  }
  // A19 — oversized request body (memory exhaustion)
  {
    const raw = JSON.stringify({ type: "other", message: "x", junk: "A".repeat(3_000_000) });
    const r = await call(R.reports, "POST", "/api/reports", { raw });
    report("A19", "3 MB request body accepted and parsed", r.status !== 413, `status ${r.status}`);
  }
  // A20 — impossible GPS coordinates in a trip
  {
    const r = await call((await import("../src/app/api/trips/route")) as unknown as Mod, "POST", "/api/trips", {
      token: aliceTok,
      body: { travelerName: "Al", travelerPhone: "+12345", emergencyContact: { name: "Mo", phone: "+23456" }, route: [{ name: "x", location: { coordinates: [999, -999] } }], departAt: new Date().toISOString(), expectedReturnAt: new Date(Date.now() + 864e5).toISOString() },
    });
    report("A20", "Store invalid coordinates (999, -999)", r.status === 201, `status ${r.status}`);
  }

  // ---------- normal use must still work ----------
  const checks: [string, boolean][] = [];
  {
    const r = await call(R.login, "POST", "/api/auth/login", { body: { login: "bob@x.io", password: "Correct-Horse-9" } });
    checks.push(["Login with the right password", r.status === 200 && !!r.json.token]);
    const p = await call(R.places, "GET", "/api/places");
    checks.push(["Anonymous visitor lists places", p.status === 200 && p.json.items.length > 0]);
    const g = await call(R.guides, "GET", "/api/guides");
    checks.push(["Guides list still shows name and rate", g.status === 200 && g.json.items[0]?.dailyRate === 2500]);
    const b = await call(R.bookings, "POST", "/api/bookings", { token: bobTok, body: { itemType: "guide", itemId: String(store.Guide[0]._id), startDate: new Date(Date.now() + 864e5).toISOString() } });
    checks.push(["Tourist books a guide", b.status === 201]);
    const c = await call(R.places, "POST", "/api/places", {
      cookie: editorTok,
      headers: { origin: "http://localhost:3000" },
      body: { slug: "ok-" + Date.now(), name: { ar: "x" }, category: "museum", region: "adrar", location: { type: "Point", coordinates: [-15.9, 18.1] } },
    });
    checks.push(["Dashboard (same site) creates a place", c.status === 201]);
    smsLog.length = 0;
    const sos = await call(R.reports, "POST", "/api/reports", { token: aliceTok, body: { type: "sos", location: { type: "Point", coordinates: [-12.3, 20.4] } } });
    checks.push(["Real SOS still reaches the authorities", sos.status === 201 && smsLog.length > 0]);
    const rv = await call(R.reviews, "POST", "/api/reviews", { token: aliceTok, body: { targetType: "place", targetId: String(place._id), rating: 4, photos: ["https://cdn.example/p.jpg"] } });
    checks.push(["Review with an https photo", rv.status === 201 || rv.status === 409]);
    const st = await call(R.stats, "GET", "/api/stats", { token: editorTok });
    checks.push(["Staff opens statistics", st.status === 200]);
  }

  // ---------- report ----------
  const worked = results.filter((r) => r.worked);
  origLog("\nID   RESULT      ATTACK");
  for (const r of results) origLog(`${r.id.padEnd(4)} ${r.worked ? "VULNERABLE" : "blocked   "}  ${r.name}  — ${r.detail}`);
  origLog(`\n${worked.length} of ${results.length} attacks worked.`);
  origLog("\nNORMAL USE");
  for (const [n, ok] of checks) origLog(`${ok ? "ok  " : "FAIL"}  ${n}`);
  process.exit(worked.length || checks.some(([, ok]) => !ok) ? 1 : 0);
}

main().catch((e) => {
  console.log = origLog;
  origLog("harness error", e);
  process.exit(2);
});
