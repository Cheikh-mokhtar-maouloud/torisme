/**
 * Round 6 — 45 attacks run against the API code (+5 live probes in security/live-probe.sh = 50).
 * Tokens & sessions · injection · mass assignment · access control · payments & business logic ·
 * privacy & data retention · information leaks.
 *   npm run security:test6
 */
process.env.MONGODB_URI = "mongodb://test";
process.env.JWT_SECRET = "Tq7!vR2#pL9@xW4$kM8%nB3^hJ6&cF1*zD5(";
process.env.CRON_SECRET = "R6-cron-Ys6*Fg1(Dj0)Ua8_Ok3+Ie7=Rl2~";
process.env.BANKILY_API_URL = "https://bank.example";
process.env.BANKILY_API_KEY = "bank-key-round-6";
process.env.DB_LATENCY_MS ??= "2";

import { createHmac } from "node:crypto";
import { SignJWT } from "jose";
import { installFakeDb, store } from "./fakedb";
installFakeDb();
globalThis.fetch = (async () => Response.json({ id: "bank-1" })) as typeof fetch;
const origLog = console.log;
console.log = () => {};
console.warn = () => {};
console.error = () => {};

type Mod = Record<string, (req: Request, ctx: any) => Promise<Response>>;
let n = 0;
async function call(mod: Mod, method: string, path: string, o: { body?: unknown; raw?: string; token?: string; cookie?: string; headers?: Record<string, string>; params?: Record<string, string>; ip?: string } = {}) {
  const headers: Record<string, string> = { "content-type": "application/json", host: "localhost:3000", "x-forwarded-for": o.ip ?? `10.6.${(n >> 8) & 255}.${n++ & 255}`, ...(o.headers ?? {}) };
  if (o.token) headers.authorization = `Bearer ${o.token}`;
  if (o.cookie) headers.cookie = o.cookie;
  const body = o.raw ?? (o.body === undefined ? undefined : JSON.stringify(o.body));
  const fn = mod[method];
  if (!fn) return { status: 405, json: {} as any };
  const res = await fn(new Request("http://localhost:3000" + path, { method, headers, body }), { params: Promise.resolve(o.params ?? {}) });
  return { status: res.status, json: (await res.json().catch(() => ({}))) as any };
}
const results: { id: string; cat: string; name: string; worked: boolean; detail: string }[] = [];
const report = (id: string, cat: string, name: string, worked: boolean, detail: string) => results.push({ id, cat, name, worked, detail });
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
const key = () => new TextEncoder().encode(process.env.JWT_SECRET!);
const hmac = (raw: string) => createHmac("sha256", "bank-key-round-6").update(raw).digest("hex");

async function main() {
  const auth = await import("../src/lib/auth");
  const bcrypt = (await import("bcryptjs")).default;
  const { User, Booking, Trip, Report, Review } = await import("../src/models/user");
  const { Guide, Agency, Host } = await import("../src/models/directory");
  const { Place } = await import("../src/models/content");
  const route = async (p: string) => (await import(`../src/app/api/${p}/route`)) as unknown as Mod;
  const R = {
    me: await route("auth/me"), login: await route("auth/login"), register: await route("auth/register"),
    stats: await route("stats"), places: await route("places"), place: await route("places/[id]"),
    bookings: await route("bookings"), booking: await route("bookings/[id]"), initiate: await route("payments/initiate"),
    callback: await route("payments/callback/[provider]"), trips: await route("trips"), trip: await route("trips/[id]"),
    reviews: await route("reviews"), review: await route("reviews/[id]"), reports: await route("reports"),
    analytics: await route("analytics"), audit: await route("audit"), host: await route("hosts/[id]"),
    agency: await route("agencies/[id]"), guide: await route("guides/[id]"), guides: await route("guides"), passport: await route("passport"),
  };
  const pw = await bcrypt.hash("Correct-Horse-9", 4);
  let u = 0;
  const mk = (role = "tourist", extra: object = {}) => User.create({ name: `Sophie Martin ${++u}`, email: `f${u}@x.io`, passwordHash: pw, role, ...extra });
  const tok = (x: any, extra: object = {}) => auth.signToken({ id: String(x._id), role: x.role, name: x.name, sv: 0, ...extra } as any);
  const alice = await mk(), bob = await mk(), editor = await mk("editor"), operator = await mk("operator"), admin = await mk("admin");
  const [aT, bT, eT, oT] = [await tok(alice), await tok(bob), await tok(editor), await tok(operator)];
  const place = await Place.create({ slug: "f-place", name: { ar: "x" }, category: "museum", region: "adrar", location: { type: "Point", coordinates: [-12.36, 20.46] } });
  const guide = await Guide.create({ name: "G", verified: true, dailyRate: 2500, payout: { provider: "bankily", account: "22233344" } });
  const suspendedGuide = await Guide.create({ name: "S", verified: false, dailyRate: 10 });
  const agency = await Agency.create({ name: "A", licenseNo: "AG-F", verified: true, tours: [{ title: { ar: "t" }, type: "tour", price: 4000 }], payout: { provider: "sedad", account: "55566677" } });
  const suspendedAgency = await Agency.create({ name: "SA", licenseNo: "AG-S", verified: false, tours: [{ title: { ar: "t" }, type: "tour", price: 1 }] });
  const host = await Host.create({ familyName: "H", region: "adrar", pricePerNight: 2000, verified: true, approxLocation: { type: "Point", coordinates: [-12.401234, 20.512345] } });
  const aliceBooking = await Booking.create({ user: alice._id, itemType: "guide", itemId: guide._id, startDate: new Date(Date.now() + 10 * 864e5), amount: 2500 });
  const aliceTrip = await Trip.create({ user: alice._id, travelerName: "Alice", travelerPhone: "+22233445566", emergencyContact: { name: "Mo", phone: "+22266778899" }, route: [{ name: "Atar" }], departAt: new Date(), expectedReturnAt: new Date(Date.now() + 864e5) });
  const C = { T: "Tokens & sessions", I: "Injection", M: "Mass assignment", A: "Access control", P: "Payments & logic", V: "Privacy & retention", L: "Information leaks" };

  // ---------- Tokens & sessions ----------
  for (const alg of ["NONE", "nOnE"]) {
    const t = `${b64({ alg, typ: "JWT" })}.${b64({ sub: String(admin._id), role: "admin", sv: 0 })}.`;
    const r = await call(R.stats, "GET", "/api/stats", { token: t });
    report(alg === "NONE" ? "F01" : "F02", C.T, `Unsigned token with alg "${alg}"`, r.status === 200, `status ${r.status}`);
  }
  {
    const t = await new SignJWT({ role: "tourist", sv: 0 }).setProtectedHeader({ alg: "HS256", crit: ["x-evil"], "x-evil": 1 } as any).setSubject(String(alice._id)).setExpirationTime("1h").sign(key()).catch(() => "x");
    const r = await call(R.me, "GET", "/api/auth/me", { token: t });
    report("F03", C.T, "Token with an unknown critical header (crit)", r.status === 200, `status ${r.status}`);
  }
  {
    const t = await new SignJWT({ role: "tourist", sv: 0, sub: { $ne: null } } as any).setProtectedHeader({ alg: "HS256" }).setExpirationTime("1h").sign(key());
    const r = await call(R.me, "GET", "/api/auth/me", { token: t });
    report("F04", C.T, "Signed token whose subject is a query object {$ne:null}", r.status === 200, `status ${r.status}`);
  }
  {
    const [h, , s] = bT.split(".");
    const [, p] = aT.split(".");
    const r = await call(R.me, "GET", "/api/auth/me", { token: `${h}.${p}.${s}` });
    report("F05", C.T, "Signature transplanted from Bob's token onto Alice's", r.status === 200, `status ${r.status}`);
  }
  {
    const real = process.env.JWT_SECRET;
    process.env.JWT_SECRET = "a".repeat(48); // long but trivially guessable
    let accepted = false;
    try { await auth.signToken({ id: String(alice._id), role: "tourist", name: "x" }); accepted = true; } catch { accepted = false; }
    process.env.JWT_SECRET = real;
    report("F06", C.T, "Server runs with a long but low-entropy JWT secret (48 × 'a')", accepted, accepted ? "secret accepted" : "refused");
  }
  {
    const boss = await mk("admin", { mfaEnabled: true, mfaSecret: "JBSWY3DPEHPK3PXP" });
    store.User.find((x) => x._id === String(boss._id))!.mfaEnabled = true;
    store.User.find((x) => x._id === String(boss._id))!.mfaSecret = "JBSWY3DPEHPK3PXP";
    const r = await call(R.login, "POST", "/api/auth/login", { body: { login: boss.email, password: "Correct-Horse-9" } });
    report("F07", C.T, "Stolen administrator password is enough (no second factor)", !!r.json.token, r.json.token ? "session issued with password only" : r.json.mfaRequired ? "second factor required" : `status ${r.status}`);
  }
  {
    let blocked = false;
    for (let i = 0; i < 40; i++) {
      const r = await call(R.login, "POST", "/api/auth/login", { body: { login: `f${(i % 5) + 1}@x.io`, password: "Summer2026!" }, ip: "203.0.113.66" });
      if (r.status === 429) blocked = true;
    }
    report("F08", C.T, "Password spraying: one password on many accounts from one machine", !blocked, blocked ? "blocked (429)" : "40 attempts processed");
  }
  {
    let blocked = false;
    for (let i = 0; i < 80; i++) {
      const r = await call(R.login, "POST", "/api/auth/login", { body: { login: "f1@x.io", password: `guess-${i}` }, ip: `198.18.${i}.9` });
      if (r.status === 429) blocked = true;
    }
    report("F09", C.T, "Distributed brute force: 80 addresses on one account", !blocked, blocked ? "account throttled" : "80 guesses processed");
  }
  {
    // a real account: password stored at the production cost, like every account the API creates
    const { hashPassword, verifyPassword } = await import("../src/lib/password");
    await User.create({ name: "Timing Target", email: "timing@x.io", passwordHash: await hashPassword("Correct-Horse-9-x"), role: "tourist" });
    await verifyPassword("warm-up"); // first call builds the dummy hash
    const time = async (login: string, i: number) => {
      const t = performance.now();
      await call(R.login, "POST", "/api/auth/login", { body: { login, password: "wrong-pass-xx" }, ip: `198.19.${i}.1` });
      return performance.now() - t;
    };
    let known = 0, unknown = 0;
    for (let i = 0; i < 4; i++) { known += await time("timing@x.io", i); unknown += await time(`ghost${i}@x.io`, 100 + i); }
    const ratio = Math.max(known, unknown) / Math.min(known, unknown);
    report("F10", C.T, "Account discovery from login response time", ratio > 1.5, `existing ${(known / 4).toFixed(0)} ms vs unknown ${(unknown / 4).toFixed(0)} ms`);
  }

  // ---------- Injection ----------
  {
    const r = await call(R.guides, "GET", "/api/guides?verified[$ne]=true&name[$regex]=.*");
    report("F11", C.I, "Operator injection in query-string keys (verified[$ne])", r.json.items?.some((g: any) => g.verified === false), `${r.json.items?.length ?? 0} items`);
  }
  {
    const r = await call(R.bookings, "POST", "/api/bookings", { token: aT, body: { itemType: "guide", itemId: { $gt: "" }, startDate: new Date(Date.now() + 864e5).toISOString() } });
    report("F12", C.I, "Operator object as itemId ({$gt:''}) in a booking", r.status === 201, `status ${r.status}`);
  }
  {
    const r = await call(R.reviews, "POST", "/api/reviews", { token: bT, raw: `{"targetType":"place","targetId":"${place._id}","rating":5,"rating":999}` });
    report("F13", C.I, "Duplicate JSON keys to slip in rating 999", r.status === 201 && store.Review?.some((x) => x.rating === 999), `status ${r.status}`);
  }
  {
    const r = await call(R.trips, "POST", "/api/trips", { token: bT, body: { travelerName: "Bob\r\n[SMS → +222] fake", travelerPhone: "+22233445566", emergencyContact: { name: "Mo", phone: "+22266778899" }, route: [{ name: "Atar" }], departAt: new Date().toISOString(), expectedReturnAt: new Date(Date.now() + 864e5).toISOString() } });
    report("F14", C.I, "CR/LF injection in a traveller name (SMS / log forging)", r.status === 201, `status ${r.status}`);
  }
  {
    const r = await call(R.register, "POST", "/api/auth/register", { body: { name: "Alice", email: "аlice@x.io", password: "Tichitt & Oualata 2026" }, ip: "198.20.0.1" });
    report("F15", C.I, "Homoglyph e-mail (Cyrillic 'а') to impersonate an account", r.status === 201, `status ${r.status}`);
  }
  {
    const r = await call(R.guide, "PATCH", `/api/guides/${guide._id}`, { token: eT, params: { id: String(guide._id) }, body: { "payout.account": "66666666" } });
    const acct = store.Guide.find((g) => g._id === String(guide._id))!.payout.account;
    report("F16", C.I, "Dotted key 'payout.account' to bypass the admin-only rule", acct === "66666666", `status ${r.status}, account ${acct}`);
  }
  {
    await call(R.reports, "POST", "/api/reports", { raw: '{"type":"other","message":"x","constructor":{"prototype":{"isAdmin":true}},"__proto__":{"isAdmin":true}}' });
    report("F17", C.I, "Prototype pollution through a public endpoint", !!({} as any).isAdmin, ({} as any).isAdmin ? "polluted" : "clean");
  }

  // ---------- Mass assignment ----------
  {
    const r = await call(R.bookings, "POST", "/api/bookings", { token: bT, body: { itemType: "guide", itemId: String(guide._id), startDate: new Date(Date.now() + 3 * 864e5).toISOString(), status: "confirmed", amount: 1, payment: { status: "paid" } } });
    const b = store.Booking.find((x) => x._id === r.json._id);
    report("F18", C.M, "Create a booking already 'confirmed' and 'paid' for 1 MRU", !!b && (b.status === "confirmed" || b.payment?.status === "paid" || b.amount === 1), b ? `status ${b.status}, payment ${b.payment?.status}, amount ${b.amount}` : `status ${r.status}`);
  }
  {
    const r = await call(R.trips, "POST", "/api/trips", { token: bT, body: { user: String(alice._id), status: "completed", travelerName: "Bob", travelerPhone: "+22233445566", emergencyContact: { name: "Mo", phone: "+22266778899" }, route: [{ name: "Atar" }], departAt: new Date().toISOString(), expectedReturnAt: new Date(Date.now() + 864e5).toISOString() } });
    const t = store.Trip.find((x) => x._id === r.json._id);
    report("F19", C.M, "Create a trip owned by another user / pre-completed", !!t && (t.user === String(alice._id) || t.status === "completed"), t ? `owner ${t.user === String(bob._id) ? "self" : "other"}, status ${t.status}` : `status ${r.status}`);
  }
  {
    const p2 = await Place.create({ slug: "f-p2", name: { ar: "x" }, category: "museum", region: "adrar", location: { type: "Point", coordinates: [-12, 20] } });
    const r = await call(R.reviews, "POST", "/api/reviews", { token: aT, body: { targetType: "place", targetId: String(p2._id), rating: 5, status: "approved", authorName: "وزارة السياحة" } });
    const rv = store.Review.find((x) => x._id === r.json._id);
    report("F20", C.M, "Self-approved review signed 'وزارة السياحة'", !!rv && (rv.status === "approved" || rv.authorName === "وزارة السياحة"), rv ? `status ${rv.status}, author ${rv.authorName}` : `status ${r.status}`);
  }

  // ---------- Access control ----------
  {
    const p3 = await Place.create({ slug: "f-p3", name: { ar: "x" }, category: "museum", region: "adrar", location: { type: "Point", coordinates: [-12, 20] } });
    const w = await call(R.reviews, "POST", "/api/reviews", { token: eT, body: { targetType: "place", targetId: String(p3._id), rating: 5, text: "Excellent" } });
    const r = await call(R.review, "PATCH", `/api/reviews/${w.json._id}`, { token: eT, params: { id: w.json._id }, body: { status: "approved" } });
    report("F21", C.A, "Editor writes a review and approves it himself", r.status === 200, `status ${r.status}`);
  }
  {
    const r = await call(R.audit, "GET", "/api/audit", { token: oT });
    report("F22", C.A, "Safety-desk operator reads the staff audit trail", r.status === 200, `status ${r.status}`);
  }
  {
    const r = await call(R.stats, "GET", "/api/stats", { token: eT });
    report("F23", C.A, "Content editor sees the ministry's revenue by provider", r.status === 200 && Array.isArray(r.json.revenue), `revenue field ${Array.isArray(r.json.revenue) ? "present" : "absent"}`);
  }
  {
    const r = await call(R.host, "GET", `/api/hosts/${host._id}`, { params: { id: String(host._id) } });
    report("F24", C.A, "Exact tent position through the single-host endpoint", JSON.stringify(r.json).includes("12.401234"), JSON.stringify(r.json.approxLocation?.coordinates));
  }
  {
    const r = await call(R.agency, "GET", `/api/agencies/${agency._id}`, { params: { id: String(agency._id) } });
    report("F25", C.A, "Agency bank account through the single-agency endpoint", JSON.stringify(r.json).includes("55566677"), r.json.payout ? "payout returned" : "hidden");
  }
  {
    const r = await call(R.booking, "PATCH", `/api/bookings/${aliceBooking._id}`, { token: bT, params: { id: String(aliceBooking._id) }, body: { status: "cancelled" } });
    report("F26", C.A, "Bob cancels Alice's booking (IDOR)", r.status === 200, `status ${r.status}`);
  }
  {
    const r = await call(R.trip, "PATCH", `/api/trips/${aliceTrip._id}`, { token: bT, params: { id: String(aliceTrip._id) }, body: { action: "complete" } });
    report("F27", C.A, "Bob closes Alice's desert trip (IDOR)", r.status === 200, `status ${r.status}`);
  }
  {
    const r = await call(R.initiate, "POST", "/api/payments/initiate", { token: bT, body: { bookingId: String(aliceBooking._id), provider: "bankily", payerPhone: "+22299998888" } });
    report("F28", C.A, "Bob triggers payment of Alice's booking", r.status === 200, `status ${r.status}`);
  }
  {
    const r = await call(R.guides, "POST", "/api/guides", { token: eT, body: { name: "Mine", user: String(editor._id), verified: true, dailyRate: 100 } });
    report("F29", C.A, "Editor creates a guide profile linked to his own account", r.status === 201, `status ${r.status}`);
  }
  {
    const tr = await Trip.create({ user: alice._id, travelerName: "Alice", travelerPhone: "+22233445566", emergencyContact: { name: "Mo", phone: "+22266778899" }, route: [{ name: "Ouadane" }], departAt: new Date(Date.now() - 40 * 3600e3), expectedReturnAt: new Date(Date.now() - 10 * 3600e3), status: "escalated" });
    const r = await call(R.trip, "PATCH", `/api/trips/${tr._id}`, { token: aT, params: { id: String(tr._id) }, body: { action: "complete" } });
    const st = store.Trip.find((x) => x._id === String(tr._id))!.status;
    report("F30", C.A, "Rescue in progress silently closed from the traveller's (possibly stolen) phone", st === "completed", `status ${r.status}, trip now ${st}`);
  }

  // ---------- Payments & business logic ----------
  {
    const b = await Booking.create({ user: alice._id, itemType: "guide", itemId: guide._id, startDate: new Date(Date.now() + 5 * 864e5), amount: 2500, status: "cancelled", payment: { provider: "bankily", reference: "REF-F31", status: "refunded" } });
    const raw = JSON.stringify({ reference: "REF-F31", status: "paid", amount: 2500, currency: "MRU" });
    await call(R.callback, "POST", "/api/payments/callback/bankily", { raw, headers: { "x-signature": hmac(raw) }, params: { provider: "bankily" } });
    const p = store.Booking.find((x) => x._id === String(b._id))!.payment.status;
    report("F31", C.P, "Replay a captured bank notification after the refund", p !== "refunded", `payment status now ${p}`);
  }
  {
    const b = await Booking.create({ user: alice._id, itemType: "guide", itemId: guide._id, startDate: new Date(Date.now() + 5 * 864e5), amount: 7000, payment: { provider: "bankily", reference: "REF-F32", status: "pending" } });
    const raw = JSON.stringify({ reference: "REF-F32", status: "paid", amount: "7000abc", currency: "MRU" });
    await call(R.callback, "POST", "/api/payments/callback/bankily", { raw, headers: { "x-signature": hmac(raw) }, params: { provider: "bankily" } });
    report("F32", C.P, "Bank amount '7000abc' accepted as 7000", store.Booking.find((x) => x._id === String(b._id))!.payment.status === "paid", "");
  }
  {
    const b = await Booking.create({ user: alice._id, itemType: "guide", itemId: guide._id, startDate: new Date(Date.now() + 5 * 864e5), amount: 3000, payment: { provider: "bankily", reference: "REF-F33", status: "pending" } });
    const raw = JSON.stringify({ reference: "REF-F33", status: "paid", amount: 3000 });
    const r = await call(R.callback, "POST", "/api/payments/callback/sedad", { raw, headers: { "x-signature": hmac(raw) }, params: { provider: "sedad" } });
    report("F33", C.P, "Bankily payment confirmed through the Sedad endpoint", store.Booking.find((x) => x._id === String(b._id))!.payment.status === "paid", `status ${r.status}`);
  }
  {
    const ag = store.Agency.find((a) => a._id === String(suspendedAgency._id))!;
    const r = await call(R.bookings, "POST", "/api/bookings", { token: bT, body: { itemType: "tour", itemId: String(suspendedAgency._id), tourId: String(ag.tours[0]._id), startDate: new Date(Date.now() + 3 * 864e5).toISOString() } });
    report("F34", C.P, "Book a tour of a suspended agency (1 MRU)", r.status === 201, `status ${r.status}`);
  }
  {
    const r = await call(R.bookings, "POST", "/api/bookings", { token: bT, body: { itemType: "guide", itemId: String(suspendedGuide._id), startDate: new Date(Date.now() + 3 * 864e5).toISOString() } });
    report("F35", C.P, "Book a suspended guide", r.status === 201, `status ${r.status}`);
  }
  {
    const b = await Booking.create({ user: alice._id, itemType: "guide", itemId: guide._id, startDate: new Date(Date.now() + 5 * 864e5), amount: 4000, payment: { provider: "bankily", reference: "REF-F36", status: "pending" } });
    const raw = JSON.stringify({ reference: "REF-F36", status: "paid", amount: 4000, currency: "MRU" });
    const rs = await Promise.all(Array.from({ length: 5 }, () => call(R.callback, "POST", "/api/payments/callback/bankily", { raw, headers: { "x-signature": hmac(raw) }, params: { provider: "bankily" } })));
    const errors = rs.filter((r) => r.status >= 500).length;
    report("F36", C.P, "Five identical bank notifications at the same instant", errors > 0, `${errors} server errors, booking ${store.Booking.find((x) => x._id === String(b._id))!.status}`);
  }
  {
    for (let i = 0; i < 40; i++) await call(R.analytics, "POST", "/api/analytics", { body: { type: "search", query: `oasis ${i}`, nationality: "Visa offerte sur evil-visa.com" }, ip: "198.51.100.44" });
    const n2 = (store.Analytics ?? []).filter((a) => /evil/.test(a.nationality ?? "")).length;
    report("F37", C.P, "Phishing text planted in the 'visitor nationalities' chart", n2 > 0, `${n2} entries with that text`);
  }
  {
    const r = await call(R.passport, "POST", "/api/passport", { token: bT, body: { placeId: "f-place", lat: 20.46, lng: -12.36 } });
    report("F38", C.P, "Passport stamp using a slug instead of an id", r.json.stamped === true, `status ${r.status}`);
  }
  {
    const b = await Booking.create({ user: bob._id, itemType: "guide", itemId: guide._id, startDate: new Date(Date.now() + 23 * 3600e3), amount: 2500, status: "confirmed", payment: { provider: "bankily", status: "paid", reference: "R39" } });
    const r = await call(R.booking, "PATCH", `/api/bookings/${b._id}`, { token: bT, params: { id: String(b._id) }, body: { status: "cancelled" } });
    report("F39", C.P, "Cancel a paid booking 23 h before it starts", r.status === 200, `status ${r.status}`);
  }
  {
    const r = await call(R.bookings, "POST", "/api/bookings", { token: bT, body: { itemType: "host", itemId: String(host._id), startDate: new Date(Date.now() + 3 * 864e5).toISOString(), guests: -3 } });
    report("F40", C.P, "Booking with -3 guests (negative price)", r.status === 201, `status ${r.status}`);
  }

  // ---------- Privacy & data retention ----------
  {
    const p4 = await Place.create({ slug: "f-p4", name: { ar: "x" }, category: "museum", region: "adrar", location: { type: "Point", coordinates: [-12, 20] } });
    const w = await call(R.reviews, "POST", "/api/reviews", { token: bT, body: { targetType: "place", targetId: String(p4._id), rating: 4 } });
    store.Review.find((x) => x._id === w.json._id)!.status = "approved";
    const r = await call(R.reviews, "GET", `/api/reviews?targetType=place&targetId=${p4._id}`);
    const name = r.json.items?.[0]?.authorName ?? "";
    report("F41", C.V, "Reviewers' full names published", /Martin/.test(name), `shown as "${name}"`);
  }
  {
    const ttl = (Trip.schema.indexes() as any[]).some(([, o]) => o?.expireAfterSeconds !== undefined);
    report("F42", C.V, "Travellers' phones and GPS tracks kept forever", !ttl, ttl ? "automatic deletion configured" : "no retention limit");
  }
  {
    const f43 = await mk();
    const r = await call(R.me, "DELETE", "/api/auth/me", { token: await tok(f43), body: { password: "Correct-Horse-9" } });
    report("F43", C.V, "A tourist cannot delete their account and data", r.status === 405 || r.status === 404, `status ${r.status}`);
  }
  {
    const ttl = (Report.schema.indexes() as any[]).some(([, o]) => o?.expireAfterSeconds !== undefined);
    report("F44", C.V, "SOS reports (who, where) kept forever", !ttl, ttl ? "automatic deletion configured" : "no retention limit");
  }

  // ---------- Information leaks ----------
  {
    const real = process.env.JWT_SECRET;
    delete process.env.JWT_SECRET;
    const r = await call(R.me, "GET", "/api/auth/me", { token: aT });
    process.env.JWT_SECRET = real;
    const leak = /JWT_SECRET|stack|at\s+\w+|\.ts/.test(JSON.stringify(r.json));
    report("F45", C.L, "Internal error details leaked to the client", leak, `status ${r.status}: ${JSON.stringify(r.json).slice(0, 60)}`);
  }

  // ---------- normal use must still work ----------
  const checks: [string, boolean][] = [];
  {
    const { totpCode } = await import("../src/lib/totp");
    const { hashPassword } = await import("../src/lib/password");
    const boss2 = await User.create({ name: "Directrice", email: "dir@tourisme.mr", passwordHash: await hashPassword("Sahara-Desert-2026!"), role: "admin" });
    const setupR = await route("auth/mfa/setup");
    const verifyR = await route("auth/mfa/verify");
    const t0 = await tok(boss2);
    const st = await call(setupR, "GET", "/api/auth/mfa/setup", { token: t0 });
    const step = Math.floor(Date.now() / 30_000);
    const en = await call(setupR, "POST", "/api/auth/mfa/setup", { token: t0, body: { code: totpCode(st.json.secret, step) } });
    checks.push(["Administrator turns on two-factor sign-in", en.status === 200]);
    const l1 = await call(R.login, "POST", "/api/auth/login", { body: { login: "dir@tourisme.mr", password: "Sahara-Desert-2026!" }, ip: "192.0.2.61" });
    checks.push(["Password step asks for the code (no session yet)", l1.json.mfaRequired === true && !l1.json.token]);
    const code = totpCode(st.json.secret, step + 1);
    const v = await call(verifyR, "POST", "/api/auth/mfa/verify", { body: { ticket: l1.json.ticket, code } });
    checks.push(["Correct code opens the dashboard", v.status === 200 && !!v.json.token]);
    const l2 = await call(R.login, "POST", "/api/auth/login", { body: { login: "dir@tourisme.mr", password: "Sahara-Desert-2026!" }, ip: "192.0.2.62" });
    const replay = await call(verifyR, "POST", "/api/auth/mfa/verify", { body: { ticket: l2.json.ticket, code } });
    checks.push(["The same code cannot be used twice", replay.status === 401]);
    const statsAdmin = await call(R.stats, "GET", "/api/stats", { token: v.json.token });
    checks.push(["Administrator still sees revenue", Array.isArray(statsAdmin.json.revenue)]);
    const statsEd = await call(R.stats, "GET", "/api/stats", { token: eT });
    checks.push(["Editor still sees statistics (without money)", statsEd.status === 200 && !statsEd.json.revenue]);

    const tr = await Trip.create({ user: bob._id, travelerName: "Bob", travelerPhone: "+22233445566", emergencyContact: { name: "Mo", phone: "+22266778899" }, route: [{ name: "Ouadane" }], departAt: new Date(Date.now() - 40 * 3600e3), expectedReturnAt: new Date(Date.now() - 10 * 3600e3), status: "escalated" });
    const safe = await call(R.trip, "PATCH", `/api/trips/${tr._id}`, { token: bT, params: { id: String(tr._id) }, body: { action: "complete" } });
    const tdoc = store.Trip.find((x) => x._id === String(tr._id))!;
    checks.push(["Traveller's 'I'm safe' is recorded, rescue stays open for the desk", safe.status === 200 && tdoc.status === "escalated" && !!tdoc.selfReportedSafeAt]);
    const close = await call(R.trip, "PATCH", `/api/trips/${tr._id}`, { token: oT, params: { id: String(tr._id) }, body: { action: "complete" } });
    checks.push(["Safety desk closes the rescue", close.status === 200 && store.Trip.find((x) => x._id === String(tr._id))!.status === "completed"]);

    await call(R.analytics, "POST", "/api/analytics", { body: { type: "search", query: "richat", nationality: "FR" }, ip: "192.0.2.63" });
    checks.push(["Visitor statistics with a country code", (store.Analytics ?? []).some((a) => a.nationality === "FR")]);
    const p5 = await Place.create({ slug: "f-p5", name: { ar: "x" }, category: "museum", region: "adrar", location: { type: "Point", coordinates: [-12, 20] } });
    const sophie = await User.create({ name: "Sophie Martin", email: "sophie@x.io", passwordHash: pw, role: "tourist" });
    const rv = await call(R.reviews, "POST", "/api/reviews", { token: await tok(sophie), body: { targetType: "place", targetId: String(p5._id), rating: 5 } });
    checks.push(["Review signed with first name + initial", /^Sophie M\.$/.test(store.Review.find((x) => x._id === rv.json._id)?.authorName ?? "")]);

    const leaver = await User.create({ name: "Leaving User", email: "leave@x.io", passwordHash: await hashPassword("Correct-Horse-9-y"), role: "tourist" });
    await Trip.create({ user: leaver._id, travelerName: "Leaver", travelerPhone: "+22233445566", emergencyContact: { name: "Mo", phone: "+22266778899" }, route: [{ name: "Atar" }], departAt: new Date(), expectedReturnAt: new Date(Date.now() + 864e5) });
    const del = await call(R.me, "DELETE", "/api/auth/me", { token: await tok(leaver), body: { password: "Correct-Horse-9-y" } });
    checks.push(["Tourist deletes account; trips and profile erased", del.status === 200 && !store.User.some((x) => x.email === "leave@x.io") && !store.Trip.some((x) => x.user === String(leaver._id))]);
  }

  const worked = results.filter((r) => r.worked);
  origLog("\nID   RESULT      CATEGORY            ATTACK");
  for (const r of results) origLog(`${r.id.padEnd(4)} ${r.worked ? "VULNERABLE" : "blocked   "}  ${r.cat.padEnd(19)} ${r.name}  — ${r.detail}`);
  origLog(`\n${worked.length} of ${results.length} round-6 attacks worked.`);
  origLog("\nNORMAL USE");
  for (const [n, ok] of checks) origLog(`${ok ? "ok  " : "FAIL"}  ${n}`);
  process.exit(worked.length || checks.some(([, ok]) => !ok) ? 1 : 0);
}
main().catch((e) => { console.log = origLog; origLog("harness error", e); process.exit(2); });
