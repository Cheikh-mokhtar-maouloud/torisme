/**
 * Round 5 — advanced techniques not used in rounds 1–4: injection into internal security keys,
 * denial of wallet (making the ministry pay for an attacker's requests), payment-request spam,
 * least-privilege gaps between staff roles, platform-wide SMS floods and destructive scripts.
 *   npm run security:test5
 */
process.env.MONGODB_URI = "mongodb://test";
process.env.JWT_SECRET = "R4-jwt-Hq8#Lm2$Vx7!Pz4@Kc9%Wn5^Bt3&"; // strong (random-looking) test secret
process.env.CRON_SECRET = "R4-cron-Ys6*Fg1(Dj0)Ua8_Ok3+Ie7=Rl2~";
process.env.AUTHORITY_PHONES = "+22200000099";
process.env.SMS_DEBUG_LOG = "true";
process.env.BANKILY_API_URL = "https://bank.example";
process.env.BANKILY_API_KEY = "bank-key";
process.env.ANTHROPIC_API_KEY = "test-key";
process.env.DB_LATENCY_MS ??= "2";

import { spawnSync } from "node:child_process";
import { installFakeDb, store } from "./fakedb";
installFakeDb();

// Count what would leave the server and cost money (bank API, translation API)
const upstream: Record<string, number> = {};
globalThis.fetch = (async (url: string | URL | Request) => {
  const host = new URL(String(url instanceof Request ? url.url : url)).host;
  upstream[host] = (upstream[host] ?? 0) + 1;
  if (host === "api.anthropic.com") return Response.json({ content: [{ type: "text", text: '{"k":{"fr":"bonjour","en":"hello"}}' }] });
  return Response.json({ id: "bank-" + Math.random(), checkoutUrl: null });
}) as typeof fetch;

const sms: string[] = [];
const origLog = console.log;
console.log = (...a: unknown[]) => { const l = String(a[0]); if (l.startsWith("[SMS-DEBUG")) sms.push(l); };
console.warn = () => {};
console.error = () => {};

type Mod = Record<string, (req: Request, ctx: any) => Promise<Response>>;
let n = 0;
async function call(mod: Mod, method: string, path: string, o: { body?: unknown; token?: string; params?: Record<string, string>; ip?: string } = {}) {
  const headers: Record<string, string> = { "content-type": "application/json", host: "localhost:3000", "x-forwarded-for": o.ip ?? `192.0.2.${(n++ % 250) + 1}` };
  if (o.token) headers.authorization = `Bearer ${o.token}`;
  const body = o.body === undefined ? undefined : JSON.stringify(o.body);
  const res = await mod[method](new Request("http://localhost:3000" + path, { method, headers, body }), { params: Promise.resolve(o.params ?? {}) });
  return { status: res.status, json: await res.json().catch(() => ({})) };
}
const results: { id: string; name: string; worked: boolean; detail: string }[] = [];
const report = (id: string, name: string, worked: boolean, detail: string) => results.push({ id, name, worked, detail });

async function main() {
  const auth = await import("../src/lib/auth");
  const bcrypt = (await import("bcryptjs")).default;
  const { User, Booking, Trip, Report } = await import("../src/models/user");
  const route = async (p: string) => (await import(`../src/app/api/${p}/route`)) as unknown as Mod;
  const R = {
    login: await route("auth/login"), initiate: await route("payments/initiate"), translate: await route("translate"),
    trips: await route("trips"), reports: await route("reports"), bookings: await route("bookings"),
  };
  const pw = await bcrypt.hash("Correct-Horse-9", 4);
  let u = 0;
  const mk = (role = "tourist", email?: string) => User.create({ name: `User ${++u}`, email: email ?? `u${u}@x.io`, passwordHash: pw, role });
  const tok = (x: any) => auth.signToken({ id: String(x._id), role: x.role, name: x.name, sv: 0 });
  const victim = await mk("tourist", "victim@x.io");
  const attacker = await mk();
  const editor = await mk("editor");
  const edTok = await tok(editor);
  await Trip.create({ user: victim._id, travelerName: "Victim", travelerPhone: "+22233445566", emergencyContact: { name: "Mo", phone: "+22266778899" }, route: [{ name: "Ouadane", location: { type: "Point", coordinates: [-11.6, 20.9] } }], departAt: new Date(), expectedReturnAt: new Date(Date.now() + 864e5), lastKnown: { location: { type: "Point", coordinates: [-11.61, 20.92] }, at: new Date() } });
  await Report.create({ type: "sos", message: "help", contactPhone: "+22233445566", location: { type: "Point", coordinates: [-11.61, 20.92] } });
  await Booking.create({ user: victim._id, itemType: "guide", itemId: victim._id, startDate: new Date(Date.now() + 5 * 864e5), amount: 5000 });

  // E1 — key injection: a crafted login name collides with the victim's own lock-out key
  {
    const VICTIM_IP = "203.0.113.77";
    for (let i = 0; i < 10; i++) await call(R.login, "POST", "/api/auth/login", { body: { login: `victim@x.io:${VICTIM_IP}`, password: "wrong" }, ip: "198.51.100.9" });
    const r = await call(R.login, "POST", "/api/auth/login", { body: { login: "victim@x.io", password: "Correct-Horse-9" }, ip: VICTIM_IP });
    report("E1", "Crafted login 'victim@x.io:<victim IP>' locks the victim out", r.status === 429, `victim's login: status ${r.status}`);
  }
  // E2 — mobile-money payment requests pushed to a stranger's phone through the ministry's merchant account
  {
    const t = await tok(attacker);
    const b = await Booking.create({ user: attacker._id, itemType: "guide", itemId: attacker._id, startDate: new Date(Date.now() + 5 * 864e5), amount: 99000 });
    const before = upstream["bank.example"] ?? 0;
    for (let i = 0; i < 20; i++) await call(R.initiate, "POST", "/api/payments/initiate", { token: t, body: { bookingId: String(b._id), provider: "bankily", payerPhone: "+22244556677" } });
    const sent = (upstream["bank.example"] ?? 0) - before;
    report("E2", "20 payment requests of 99,000 MRU pushed to a stranger's Bankily", sent > 3, `${sent} requests sent to the bank`);
  }
  // E3 — denial of wallet: a script (or a stolen editor session) burns the paid translation API
  {
    for (let i = 0; i < 250; i++) await call(R.translate, "POST", "/api/translate", { token: edTok, body: { items: [{ key: "k", lang: "ar", text: "مرحبا " + i }] } });
    const calls = upstream["api.anthropic.com"] ?? 0;
    report("E3", "250 paid translation calls in a burst", calls > 150, `${calls} billed calls`);
  }
  // E4 — least privilege: a content editor reads every traveller's phone and live position
  {
    const r = await call(R.trips, "GET", "/api/trips", { token: edTok });
    report("E4", "Content editor reads all travellers' phones and GPS positions", r.status === 200 && r.json.items?.length > 0, `status ${r.status}, others' trips returned: ${r.json.items?.length ?? 0}`);
  }
  // E5 — least privilege: SOS reports (who, where) open to every editor
  {
    const r = await call(R.reports, "GET", "/api/reports?type=sos", { token: edTok });
    report("E5", "Content editor reads SOS reports with locations", r.status === 200 && r.json.items?.length > 0, `status ${r.status}`);
  }
  // E6 — least privilege: customers' bookings, e-mails and phones open to every editor
  {
    const r = await call(R.bookings, "GET", "/api/bookings", { token: edTok });
    report("E6", "Content editor lists all customers' bookings", r.status === 200 && r.json.items?.length > 0, `status ${r.status}, others' bookings returned: ${r.json.items?.length ?? 0}`);
  }
  // E7 — platform-wide SOS flood through many throw-away accounts
  {
    sms.length = 0;
    for (let a = 0; a < 70; a++) {
      const t = await tok(await mk());
      for (let i = 0; i < 5; i++) await call(R.reports, "POST", "/api/reports", { token: t, body: { type: "sos", message: "fake" } });
    }
    const toAuth = sms.filter((l) => l.includes("+22200000099")).length;
    report("E7", "70 throw-away accounts × 5 SOS → SMS to the authorities", toAuth > 200, `${toAuth} SMS to the operations desk in one hour`);
  }
  // E8 — destructive script: running the seed against production wipes every collection
  {
    const r = spawnSync("npx", ["tsx", "security/seed-probe.mts"], {
      env: { ...process.env, NODE_ENV: "production", MONGODB_URI: "mongodb://prod", SEED_ADMIN_PASSWORD: "A-very-strong-pass-2026" },
      encoding: "utf8",
    });
    const wiped = Number((r.stdout.match(/PROBE wiped=(\d+)/) ?? [])[1] ?? 0);
    report("E8", "Seed script wipes the PRODUCTION database without asking", wiped > 0, `${wiped} collections emptied`);
  }

  // ---------- normal use must still work ----------
  const checks: [string, boolean][] = [];
  {
    const op = await mk("operator");
    const opTok = await tok(op);
    const admin = await mk("admin");
    const adTok = await tok(admin);
    checks.push(["Safety desk (operator) sees travellers' trips", (await call(R.trips, "GET", "/api/trips", { token: opTok })).json.items?.length > 0]);
    checks.push(["Safety desk reads SOS reports", (await call(R.reports, "GET", "/api/reports?type=sos", { token: opTok })).status === 200]);
    checks.push(["Administrator lists bookings", (await call(R.bookings, "GET", "/api/bookings", { token: adTok })).json.items?.length > 0]);
    const places = await route("places");
    const cr = await call(places, "POST", "/api/places", { token: edTok, body: { slug: "new-" + Date.now(), name: { ar: "x" }, category: "museum", region: "adrar", location: { type: "Point", coordinates: [-15.9, 18.1] } } });
    checks.push(["Editor still creates content", cr.status === 201]);
    const opCr = await call(places, "POST", "/api/places", { token: opTok, body: { slug: "op-" + Date.now(), name: { ar: "x" }, category: "museum", region: "adrar", location: { type: "Point", coordinates: [-15.9, 18.1] } } });
    checks.push(["Safety desk cannot edit content", opCr.status === 403]);
    const ph = await mk("tourist");
    store.User.find((x) => x._id === String(ph._id))!.phone = "+22245678901";
    const lp = await call(R.login, "POST", "/api/auth/login", { body: { login: "0022245678901", password: "Correct-Horse-9" }, ip: "192.0.2.230" });
    checks.push(["Log in with a phone number written 00222…", lp.status === 200]);
    const b = await Booking.create({ user: ph._id, itemType: "guide", itemId: ph._id, startDate: new Date(Date.now() + 5 * 864e5), amount: 4000 });
    const p1 = await call(R.initiate, "POST", "/api/payments/initiate", { token: await tok(ph), body: { bookingId: String(b._id), provider: "bankily", payerPhone: "+22245678901" } });
    checks.push(["Tourist starts a payment", p1.status === 200]);
  }

  const worked = results.filter((r) => r.worked);
  origLog("\nID   RESULT      ATTACK");
  for (const r of results) origLog(`${r.id.padEnd(4)} ${r.worked ? "VULNERABLE" : "blocked   "}  ${r.name}  — ${r.detail}`);
  origLog(`\n${worked.length} of ${results.length} round-5 attacks worked.`);
  origLog("\nNORMAL USE");
  for (const [n, ok] of checks) origLog(`${ok ? "ok  " : "FAIL"}  ${n}`);
  process.exit(worked.length || checks.some(([, ok]) => !ok) ? 1 : 0);
}
main().catch((e) => { console.log = origLog; origLog("harness error", e); process.exit(2); });
