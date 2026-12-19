/**
 * Round 4 — techniques used by professional attackers, none tried in rounds 1–3:
 * token tampering, cookie tossing, login CSRF, payment timing, privacy leaks, password crypto
 * weaknesses, insider sabotage, CPU exhaustion and duplicate-account races.
 *   npm run security:test4
 * (Host-header and file-exposure probes need the real server: see security/live-probe.sh)
 */
process.env.MONGODB_URI = "mongodb://test";
process.env.JWT_SECRET = "R3-jwt-Hq8#Lm2$Vx7!Pz4@Kc9%Wn5^Bt3&"; // strong (random-looking) test secret
process.env.CRON_SECRET = "R3-cron-Ys6*Fg1(Dj0)Ua8_Ok3+Ie7=Rl2~";
process.env.BANKILY_API_URL = "https://bank.example";
process.env.BANKILY_API_KEY = "bankily-secret-key-for-tests";
process.env.DB_LATENCY_MS ??= "8";

import { createHmac } from "node:crypto";
import { SignJWT } from "jose";
import { installFakeDb, store } from "./fakedb";
installFakeDb();

const origLog = console.log;
console.log = () => {};
console.warn = () => {};
console.error = () => {};

type Mod = Record<string, (req: Request, ctx: any) => Promise<Response>>;
let n = 0;
async function call(mod: Mod, method: string, path: string, o: { body?: unknown; raw?: string; token?: string; cookie?: string; headers?: Record<string, string>; params?: Record<string, string>; ip?: string } = {}) {
  const headers: Record<string, string> = { "content-type": "application/json", host: "localhost:3000", "x-forwarded-for": o.ip ?? `192.0.2.${(n++ % 200) + 1}`, ...(o.headers ?? {}) };
  if (o.token) headers.authorization = `Bearer ${o.token}`;
  if (o.cookie) headers.cookie = o.cookie;
  const body = o.raw ?? (o.body === undefined ? undefined : JSON.stringify(o.body));
  const res = await mod[method](new Request("http://localhost:3000" + path, { method, headers, body }), { params: Promise.resolve(o.params ?? {}) });
  return { status: res.status, json: await res.json().catch(() => ({})), headers: res.headers };
}

const results: { id: string; name: string; worked: boolean; detail: string }[] = [];
const report = (id: string, name: string, worked: boolean, detail: string) => results.push({ id, name, worked, detail });
const key = () => new TextEncoder().encode(process.env.JWT_SECRET!);

async function main() {
  const auth = await import("../src/lib/auth");
  const bcrypt = (await import("bcryptjs")).default;
  const { User, Booking, Trip } = await import("../src/models/user");
  const { Host, Guide } = await import("../src/models/directory");
  const { Place } = await import("../src/models/content");
  const route = async (p: string) => (await import(`../src/app/api/${p}/route`)) as unknown as Mod;
  const R = {
    me: await route("auth/me"), login: await route("auth/login"), register: await route("auth/register"),
    booking: await route("bookings/[id]"), callback: await route("payments/callback/[provider]"),
    hosts: await route("hosts"), reviews: await route("reviews"), trip: await route("trips/[id]"),
    stats: await route("stats"),
  };
  const pw = await bcrypt.hash("Correct-Horse-9", 4);
  let u = 0;
  const mk = (role = "tourist", extra: object = {}) => User.create({ name: `User ${++u}`, email: `u${u}@x.io`, passwordHash: pw, role, ...extra });
  const tok = (x: any) => auth.signToken({ id: String(x._id), role: x.role, name: x.name, sv: 0 });
  const alice = await mk();
  const attacker = await mk();
  const editor = await mk("editor");

  // D1 — algorithm swap: HS512 token signed with the same secret
  {
    const t = await new SignJWT({ role: "tourist", name: "x", sv: 0 }).setProtectedHeader({ alg: "HS512" }).setSubject(String(alice._id)).setExpirationTime("1h").sign(key());
    const r = await call(R.me, "GET", "/api/auth/me", { token: t });
    report("D1", "Token with a different algorithm (HS512) accepted", r.status === 200, `status ${r.status}`);
  }
  // D2 — tamper with a real token: change role / extend expiry, keep the signature
  {
    const real = await tok(alice);
    const [h, p, s] = real.split(".");
    const payload = JSON.parse(Buffer.from(p, "base64url").toString());
    payload.role = "admin";
    payload.exp = payload.exp + 10 * 365 * 86400;
    const forged = `${h}.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.${s}`;
    const r = await call(R.stats, "GET", "/api/stats", { token: forged });
    report("D2", "Edited token payload (role admin, +10 years) with original signature", r.status === 200, `status ${r.status}`);
  }
  // D3 — cookie tossing: a second mt_session cookie (set by a sibling subdomain) placed first
  {
    const victimTok = await tok(alice);
    const attackerTok = await tok(attacker);
    const r = await call(R.me, "GET", "/api/auth/me", { cookie: `mt_session=${attackerTok}; mt_session=${victimTok}` });
    const as = r.json?._id === String(attacker._id) ? "attacker's account" : r.json?._id === String(alice._id) ? "victim's account" : `status ${r.status}`;
    report("D3", "Injected duplicate session cookie swaps the victim into the attacker's account", r.json?._id === String(attacker._id), `server used ${as}`);
  }
  // D4 — login CSRF: a foreign site logs the victim's browser into the attacker's account
  {
    const r = await call(R.login, "POST", "/api/auth/login", { body: { login: "u2@x.io", password: "Correct-Horse-9" }, headers: { origin: "https://evil.example", "sec-fetch-site": "cross-site" } });
    report("D4", "Login request from another website accepted (login CSRF)", r.status === 200, `status ${r.status}`);
  }
  // D5 — payment notification after the tourist cancelled
  {
    const t = await tok(alice);
    const b = await Booking.create({ user: alice._id, itemType: "guide", itemId: alice._id, startDate: new Date(Date.now() + 10 * 864e5), amount: 5000, payment: { provider: "bankily", reference: "REF-D5", status: "pending" } });
    await call(R.booking, "PATCH", `/api/bookings/${b._id}`, { token: t, params: { id: String(b._id) }, body: { status: "cancelled" } });
    const raw = JSON.stringify({ reference: "REF-D5", status: "paid", amount: 5000, currency: "MRU" });
    const sig = createHmac("sha256", "bankily-secret-key-for-tests").update(raw).digest("hex");
    await call(R.callback, "POST", "/api/payments/callback/bankily", { raw, headers: { "x-signature": sig }, params: { provider: "bankily" } });
    const after = store.Booking.find((x) => x._id === String(b._id))!;
    report("D5", "Late payment re-activates a cancelled booking", after.status !== "cancelled", `booking status ${after.status}, payment ${after.payment.status}`);
  }
  // D6 — map the exact tents of nomad host families
  {
    await Host.create({ familyName: "F", region: "adrar", pricePerNight: 2000, verified: true, approxLocation: { type: "Point", coordinates: [-12.401234, 20.512345] } });
    const r = await call(R.hosts, "GET", "/api/hosts");
    const c = r.json.items?.[0]?.approxLocation?.coordinates ?? [];
    const precise = c.some((x: number) => Math.abs(x * 100 - Math.round(x * 100)) > 1e-6);
    report("D6", "Precise GPS of nomad families' tents in the public API", precise, `coordinates ${JSON.stringify(c)}`);
  }
  // D7 — de-anonymise reviewers (internal account id in public reviews)
  {
    const place = await Place.create({ slug: "p7", name: { ar: "p" }, category: "museum", region: "adrar", location: { type: "Point", coordinates: [-15.9, 18.1] } });
    const { Review } = await import("../src/models/user");
    await Review.create({ user: alice._id, authorName: "Alice M.", targetType: "place", targetId: place._id, rating: 5, status: "approved" });
    const r = await call(R.reviews, "GET", `/api/reviews?targetType=place&targetId=${place._id}`);
    const leaked = r.json.items?.some((x: any) => x.user);
    report("D7", "Public reviews expose the reviewer's account id", !!leaked, leaked ? "user id returned" : "hidden");
  }
  // D8 — weak passwords
  {
    const weak = ["12345678", "password1", "azertyuiop", "aaaaaaaa"];
    let ok = 0;
    for (const [i, p] of weak.entries()) {
      const r = await call(R.register, "POST", "/api/auth/register", { body: { name: "Weak User", email: `weak${i}@x.io`, password: p }, ip: `198.18.0.${i + 1}` });
      if (r.status === 201) ok++;
    }
    report("D8", "Common passwords (12345678, password1…) accepted", ok > 0, `${ok}/4 accepted`);
  }
  // D9 — bcrypt only reads 72 bytes: a different password with the same first 72 bytes logs in
  {
    const long = "Mauritanie-Adrar-Chinguetti-Ouadane-Tichitt-Oualata-Banc-Arguin-Richat-2026!";
    const reg = await call(R.register, "POST", "/api/auth/register", { body: { name: "Long Pass", email: "long@x.io", password: long }, ip: "198.18.1.1" });
    const wrong = long.slice(0, 72) + "-totally-different-ending";
    const r = await call(R.login, "POST", "/api/auth/login", { body: { login: "long@x.io", password: wrong }, ip: "198.18.1.2" });
    report("D9", "Wrong password accepted (bcrypt 72-byte truncation)", reg.status === 201 && r.status === 200, `register ${reg.status}, login with wrong tail ${r.status}`);
  }
  // D10 — insider silences a real emergency without leaving a trace
  {
    const trip = await Trip.create({ user: alice._id, travelerName: "Alice", travelerPhone: "+22233445566", emergencyContact: { name: "Mo", phone: "+22266778899" }, route: [{ name: "Ouadane" }], departAt: new Date(Date.now() - 30 * 3600e3), expectedReturnAt: new Date(Date.now() - 5 * 3600e3), status: "overdue" });
    const r = await call(R.trip, "PATCH", `/api/trips/${trip._id}`, { token: await tok(editor), params: { id: String(trip._id) }, body: { action: "complete" } });
    const traced = (store.AuditLog ?? []).some((a) => a.docId === String(trip._id));
    report("D10", "Editor closes a stranded traveller's alert, no audit record", r.status === 200 && !traced, `status ${r.status}, audited: ${traced}`);
  }
  // D11 — CPU exhaustion: many simultaneous password checks from different addresses
  {
    const { passwordStats } = await import("../src/lib/password");
    passwordStats.peak = 0;
    const rs = await Promise.all(Array.from({ length: 60 }, (_, i) => call(R.login, "POST", "/api/auth/login", { body: { login: `nobody${i}@x.io`, password: "x" }, ip: `100.64.${i}.1` })));
    const shed = rs.filter((r) => r.status === 503).length;
    // without a cap all 60 checks run in parallel (~15 s of CPU on one core at once)
    report("D11", "60 simultaneous logins → parallel bcrypt checks (CPU exhaustion)", passwordStats.peak > 8, `peak parallel checks ${passwordStats.peak}, answered "busy" ${shed}`);
  }
  // D12 — duplicate accounts by registering twice at the same instant
  {
    const rs = await Promise.all(Array.from({ length: 5 }, (_, i) => call(R.register, "POST", "/api/auth/register", { body: { name: "Twin", email: "twin@x.io", password: "Sahara-Desert-2026" }, ip: `198.18.2.${i + 1}` })));
    const count = store.User.filter((x) => x.email === "twin@x.io").length;
    report("D12", "Race: same e-mail registered 5 times at once", count > 1, `${count} accounts, statuses ${rs.map((r) => r.status).join(",")}`);
  }

  // ---------- normal use must still work ----------
  const checks: [string, boolean][] = [];
  {
    const reg = await call(R.register, "POST", "/api/auth/register", { body: { name: "Khadija", email: "khadija@x.io", password: "Tichitt & Oualata 2026" }, ip: "198.18.9.1" });
    checks.push(["Sign up with a strong password", reg.status === 201]);
    const li = await call(R.login, "POST", "/api/auth/login", { body: { login: "khadija@x.io", password: "Tichitt & Oualata 2026" }, headers: { origin: "http://localhost:3000", "sec-fetch-site": "same-origin" }, ip: "198.18.9.2" });
    checks.push(["Log in from the dashboard (same site)", li.status === 200]);
    const app = await call(R.login, "POST", "/api/auth/login", { body: { login: "khadija@x.io", password: "Tichitt & Oualata 2026" }, ip: "198.18.9.3" });
    checks.push(["Log in from the mobile app (no Origin header)", app.status === 200]);
    const me = await call(R.me, "GET", "/api/auth/me", { cookie: `mt_session=${li.json.token}` });
    checks.push(["Dashboard cookie session works", me.status === 200]);
    const staff = await call(R.hosts, "GET", "/api/hosts?all=1", { token: await tok(editor) });
    checks.push(["Staff see a family's exact position", JSON.stringify(staff.json).includes("-12.401234")]);
    const b = await Booking.create({ user: alice._id, itemType: "guide", itemId: alice._id, startDate: new Date(Date.now() + 9 * 864e5), amount: 7000, payment: { provider: "bankily", reference: "REF-OK", status: "pending" } });
    const raw = JSON.stringify({ reference: "REF-OK", status: "SUCCESS", amount: 7000, currency: "MRU" });
    const sig = createHmac("sha256", "bankily-secret-key-for-tests").update(raw).digest("hex");
    const cb = await call(R.callback, "POST", "/api/payments/callback/bankily", { raw, headers: { "x-signature": sig }, params: { provider: "bankily" } });
    const after = store.Booking.find((x) => x._id === String(b._id))!;
    checks.push(["Genuine bank payment confirms the booking", cb.status === 200 && after.status === "confirmed"]);
  }

  const worked = results.filter((r) => r.worked);
  origLog("\nID   RESULT      ATTACK");
  for (const r of results) origLog(`${r.id.padEnd(4)} ${r.worked ? "VULNERABLE" : "blocked   "}  ${r.name}  — ${r.detail}`);
  origLog(`\n${worked.length} of ${results.length} round-4 attacks worked.`);
  origLog("\nNORMAL USE");
  for (const [n, ok] of checks) origLog(`${ok ? "ok  " : "FAIL"}  ${n}`);
  process.exit(worked.length || checks.some(([, ok]) => !ok) ? 1 : 0);
}

main().catch((e) => {
  console.log = origLog;
  origLog("harness error", e);
  process.exit(2);
});
