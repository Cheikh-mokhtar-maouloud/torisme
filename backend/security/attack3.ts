/**
 * Round 3 attack tests — techniques not used in rounds 1 and 2:
 * race conditions, insider abuse, statistics poisoning, Unicode spoofing, deep JSON,
 * memory exhaustion, business-logic abuse, mobile configuration and log leaks.
 *   npm run security:test3
 */
process.env.MONGODB_URI = "mongodb://test";
process.env.JWT_SECRET = "R2-jwt-Hq8#Lm2$Vx7!Pz4@Kc9%Wn5^Bt3&"; // strong (random-looking) test secret
process.env.CRON_SECRET = "R2-cron-Ys6*Fg1(Dj0)Ua8_Ok3+Ie7=Rl2~";
process.env.AUTHORITY_PHONES = "+22200000099";
process.env.DB_LATENCY_MS ??= "8"; // realistic database round-trips so races can happen

import { readFileSync } from "node:fs";
import { installFakeDb, store } from "./fakedb";
installFakeDb();

const logs: string[] = [];
const origLog = console.log;
const capture = (...a: unknown[]) => logs.push(a.map(String).join(" "));
console.log = capture;
console.warn = capture;
console.error = () => {};

type Mod = Record<string, (req: Request, ctx: any) => Promise<Response>>;
let n = 0;
async function call(mod: Mod, method: string, path: string, o: { body?: unknown; raw?: string; token?: string; params?: Record<string, string>; ip?: string } = {}) {
  const headers: Record<string, string> = { "content-type": "application/json", host: "localhost:3000", "x-forwarded-for": o.ip ?? `192.0.2.${(n++ % 200) + 1}` };
  if (o.token) headers.authorization = `Bearer ${o.token}`;
  const body = o.raw ?? (o.body === undefined ? undefined : JSON.stringify(o.body));
  const res = await mod[method](new Request("http://localhost:3000" + path, { method, headers, body }), { params: Promise.resolve(o.params ?? {}) });
  return { status: res.status, json: await res.json().catch(() => ({})) };
}

const results: { id: string; name: string; worked: boolean; detail: string }[] = [];
const report = (id: string, name: string, worked: boolean, detail: string) => results.push({ id, name, worked, detail });

async function main() {
  const auth = await import("../src/lib/auth");
  const sec = await import("../src/lib/security");
  const { User } = await import("../src/models/user");
  const { Guide, Agency, Host } = await import("../src/models/directory");
  const { Place } = await import("../src/models/content");
  const route = async (p: string) => (await import(`../src/app/api/${p}/route`)) as unknown as Mod;
  const R = {
    passport: await route("passport"), bookings: await route("bookings"), booking: await route("bookings/[id]"),
    trips: await route("trips"), guide: await route("guides/[id]"), agency: await route("agencies/[id]"),
    analytics: await route("analytics"), stats: await route("stats"), register: await route("auth/register"),
    places: await route("places"), planner: await route("planner"), reports: await route("reports"),
  };
  const bcrypt = (await import("bcryptjs")).default;
  const pw = await bcrypt.hash("Correct-Horse-9", 4);
  let u = 0;
  const mk = (role = "tourist") => User.create({ name: `User ${++u}`, email: `u${u}@x.io`, passwordHash: pw, role });
  const tok = (x: any) => auth.signToken({ id: String(x._id), role: x.role, name: x.name, sv: 0 });
  const editor = await mk("editor");
  const edTok = await tok(editor);

  const sites = [[-12.36, 20.46], [-11.62, 20.93], [-9.52, 18.45], [-7.03, 17.3], [-16.25, 20.0], [-15.98, 18.09]];
  const places = [];
  for (const [i, [lng, lat]] of sites.entries()) places.push(await Place.create({ slug: `s${i}`, name: { ar: `s${i}` }, category: "historic_city", region: "adrar", location: { type: "Point", coordinates: [lng, lat] } }));
  const guide = await Guide.create({ name: "G", verified: true, dailyRate: 2500, payout: { provider: "bankily", account: "22233344" } });
  const agency = await Agency.create({ name: "A", licenseNo: "AG-1", verified: true, tours: [{ title: { ar: "t" }, type: "tour", durationDays: 1, price: 4000 }] });
  await Host.create({ familyName: "H", region: "adrar", pricePerNight: 2000, verified: true });

  // C1 — race: 6 stamps for sites 1,000 km apart, sent at the same instant
  {
    const t = await tok(await mk());
    const rs = await Promise.all(places.map((p, i) => call(R.passport, "POST", "/api/passport", { token: t, body: { placeId: String(p._id), lng: sites[i][0], lat: sites[i][1] } })));
    const ok = rs.filter((r) => r.json.stamped).length;
    report("C1", "Race: 6 simultaneous stamps defeat the impossible-travel check", ok > 1, `${ok} stamps granted`);
  }
  // C2 — race: 30 simultaneous bookings against the 10-unpaid limit
  {
    const t = await tok(await mk());
    const rs = await Promise.all(Array.from({ length: 30 }, (_, i) => call(R.bookings, "POST", "/api/bookings", { token: t, body: { itemType: "guide", itemId: String(guide._id), startDate: new Date(Date.now() + (i + 2) * 864e5).toISOString() } })));
    const ok = rs.filter((r) => r.status === 201).length;
    report("C2", "Race: 30 simultaneous bookings vs the 10-unpaid limit", ok > 10, `${ok} created`);
  }
  // C3 — race: 8 simultaneous trips vs the 3-active limit
  {
    const t = await tok(await mk());
    const body = { travelerName: "Ali Salem", travelerPhone: "+22233445566", emergencyContact: { name: "Fatima", phone: "+22266778899" }, route: [{ name: "Atar" }], departAt: new Date().toISOString(), expectedReturnAt: new Date(Date.now() + 864e5).toISOString() };
    const rs = await Promise.all(Array.from({ length: 8 }, () => call(R.trips, "POST", "/api/trips", { token: t, body })));
    const ok = rs.filter((r) => r.status === 201).length;
    report("C3", "Race: 8 simultaneous trips vs the 3-active limit", ok > 3, `${ok} created`);
  }
  // C4 — insider: an editor redirects a guide's payments to their own account
  {
    const r = await call(R.guide, "PATCH", `/api/guides/${guide._id}`, { token: edTok, params: { id: String(guide._id) }, body: { payout: { provider: "bankily", account: "66666666" } } });
    const acct = store.Guide.find((g) => g._id === String(guide._id))!.payout.account;
    report("C4", "Editor changes a guide's payout account to their own", acct === "66666666", `status ${r.status}, account now ${acct}`);
  }
  // C5 — insider: no trace of who changed what
  {
    await call(R.agency, "PATCH", `/api/agencies/${agency._id}`, { token: edTok, params: { id: String(agency._id) }, body: { verified: false } });
    const logged = (store.AuditLog ?? []).some((a) => a.docId === String(agency._id) && a.user === String(editor._id));
    report("C5", "Staff change leaves no audit trail (who / what / when)", !logged, logged ? "recorded" : "no record");
  }
  // C6 — plant a phrase at the top of the ministry's "top searches"
  {
    for (let i = 0; i < 120; i++) await call(R.analytics, "POST", "/api/analytics", { body: { type: "search", query: "free visa at evil-visa.com" }, ip: "198.51.100.200" });
    const stored = (store.Analytics ?? []).filter((a) => a.type === "search" && /evil/.test(a.query ?? "")).length;
    report("C6", "One machine plants a phishing phrase in the ministry's top searches", stored > 1, `${stored} copies counted`);
  }
  // C7 — invisible / right-to-left override characters to spoof names in the dashboard
  {
    const r = await call(R.register, "POST", "/api/auth/register", { body: { name: "Admin‮etinim​", email: "spoof@x.io", password: "Sahara-Desert-2026" } });
    report("C7", "Name with RTL-override and zero-width characters", r.status === 201, `status ${r.status}`);
  }
  // C8 — deeply nested JSON (stack exhaustion)
  {
    const raw = '{"slug":"deep","x":' + "[".repeat(40000) + "]".repeat(40000) + "}";
    let crashed = false;
    let status = 0;
    try {
      status = (await call(R.places, "POST", "/api/places", { token: edTok, raw })).status;
    } catch {
      crashed = true;
    }
    report("C8", "40,000-level nested JSON", crashed || status === 500, crashed ? "handler crashed" : `status ${status}`);
  }
  // C9 — fill the rate-limiter memory with unique keys
  {
    for (let i = 0; i < 150_000; i++) sec.rateLimit(`flood:${i}`, 1, 3_600_000);
    const size = (globalThis as any)._rl?.size ?? 0;
    report("C9", "150,000 unique keys grow the limiter's memory without bound", size > 100_000, `${size} keys held`);
  }
  // C10 — negative price slips into a booking
  {
    await call(R.agency, "PATCH", `/api/agencies/${agency._id}`, { token: edTok, params: { id: String(agency._id) }, body: { verified: true, tours: [{ title: { ar: "t" }, type: "tour", durationDays: 1, price: -5000 }] } });
    const ag = store.Agency.find((a) => a._id === String(agency._id))!;
    const t = await tok(await mk());
    const r = await call(R.bookings, "POST", "/api/bookings", { token: t, body: { itemType: "tour", itemId: String(agency._id), tourId: String(ag.tours[0]._id), startDate: new Date(Date.now() + 3 * 864e5).toISOString(), guests: 2 } });
    report("C10", "Tour priced -5,000 → booking with a negative amount", r.status === 201 && r.json.amount < 0, `status ${r.status}, amount ${r.json.amount ?? "-"}`);
  }
  // C11 — rewrite history: cancel a booking that is already completed
  {
    const owner = await mk();
    const t = await tok(owner);
    const b = await call(R.bookings, "POST", "/api/bookings", { token: t, body: { itemType: "guide", itemId: String(guide._id), startDate: new Date(Date.now() + 2 * 864e5).toISOString() } });
    const doc = store.Booking.find((x) => x._id === b.json._id)!;
    doc.status = "completed";
    doc.payment = { provider: "bankily", status: "paid", reference: "R" };
    const r = await call(R.booking, "PATCH", `/api/bookings/${b.json._id}`, { token: t, params: { id: b.json._id }, body: { status: "cancelled" } });
    report("C11", "Tourist cancels a completed, paid booking", r.status === 200, `status ${r.status}`);
  }
  // C12 — impossible coordinates in a geo search
  {
    const r = await call(R.places, "GET", "/api/places?lat=999&lng=-999&radiusKm=50");
    report("C12", "Geo search with lat=999 accepted", r.status === 200, `status ${r.status}`);
  }
  // C13 — unauthenticated trip-planner flood (DB + CPU)
  {
    let ok = 0;
    for (let i = 0; i < 150; i++) {
      const r = await call(R.planner, "POST", "/api/planner", { body: { placeIds: places.map((p) => String(p._id)) }, ip: "198.51.100.210" });
      if (r.status === 200) ok++;
    }
    report("C13", "150 planner requests from one machine", ok > 60, `${ok} processed`);
  }
  // C14 — same person, two accounts: +222… and 00222…
  {
    const a = await call(R.register, "POST", "/api/auth/register", { body: { name: "Moussa", phone: "+22231112233", password: "Sahara-Desert-2026" }, ip: "192.0.2.240" });
    const b = await call(R.register, "POST", "/api/auth/register", { body: { name: "Moussa", phone: "0022231112233", password: "Sahara-Desert-2026" }, ip: "192.0.2.241" });
    report("C14", "Register the same number twice (+222 / 00222)", a.status === 201 && b.status === 201, `${a.status} / ${b.status}`);
  }
  // C15 — personal data written in clear to server logs
  {
    logs.length = 0;
    const t = await tok(await mk());
    await call(R.reports, "POST", "/api/reports", { token: t, body: { type: "sos", message: "help", contactPhone: "+22299887766", location: { type: "Point", coordinates: [-12.3, 20.4] } }, ip: "192.0.2.250" });
    const leak = logs.some((l) => l.includes("+22299887766") || l.includes("+22200000099"));
    report("C15", "Phone numbers of travellers written to server logs", leak, leak ? "full number in logs" : "masked");
  }
  // C16 — Android backups copy the app's stored data off the phone
  {
    const app = JSON.parse(readFileSync(new URL("../../mobile/app.json", import.meta.url), "utf8"));
    const allow = app.expo.android?.allowBackup;
    report("C16", "Android auto-backup of app data enabled", allow !== false, `allowBackup: ${allow}`);
  }

  // ---------- normal use must still work ----------
  const checks: [string, boolean][] = [];
  {
    const admin = await mk("admin");
    const adTok = await tok(admin);
    const g2 = await Guide.create({ name: "G2", verified: true, dailyRate: 3000 });
    const a = await call(R.guide, "PATCH", `/api/guides/${g2._id}`, { token: adTok, params: { id: String(g2._id) }, body: { payout: { provider: "masrvi", account: "11223344" } } });
    checks.push(["Administrator updates a payout account", a.status === 200]);
    const e = await call(R.guide, "PATCH", `/api/guides/${g2._id}`, { token: edTok, params: { id: String(g2._id) }, body: { dailyRate: 3500 } });
    checks.push(["Editor updates a guide's daily rate", e.status === 200]);
    const f = await call(R.guide, "PATCH", `/api/guides/${g2._id}`, { token: edTok, params: { id: String(g2._id) }, body: { dailyRate: 3600, payout: { provider: "masrvi", account: "11223344" } } });
    checks.push(["Editor saves the full form (payout unchanged)", f.status === 200]);
    const audit = await (await route("audit")).GET(new Request("http://localhost:3000/api/audit", { headers: { authorization: `Bearer ${adTok}`, host: "localhost:3000" } }), {});
    const aj = await audit.json();
    checks.push(["Administrator reads the audit trail", audit.status === 200 && aj.items.length > 0]);
    const t = await tok(await mk());
    const b = await call(R.bookings, "POST", "/api/bookings", { token: t, body: { itemType: "guide", itemId: String(g2._id), startDate: new Date(Date.now() + 5 * 864e5).toISOString() } });
    const c = await call(R.booking, "PATCH", `/api/bookings/${b.json._id}`, { token: t, params: { id: b.json._id }, body: { status: "cancelled" } });
    checks.push(["Tourist cancels a future unpaid booking", c.status === 200]);
    const st = await call(R.passport, "POST", "/api/passport", { token: t, body: { placeId: String(places[0]._id), lng: sites[0][0], lat: sites[0][1] } });
    checks.push(["Stamp the passport on site", st.json.stamped === true]);
    await call(R.analytics, "POST", "/api/analytics", { body: { type: "search", query: "Chinguetti manuscripts" }, ip: "192.0.2.199" });
    checks.push(["A real search is counted", (store.Analytics ?? []).some((x) => x.query === "chinguetti manuscripts")]);
    const reg = await call(R.register, "POST", "/api/auth/register", { body: { name: "محمد الأمين", phone: "00222 46 11 22 33", password: "Sahara-Desert-2026" }, ip: "192.0.2.198" });
    checks.push(["Arabic name + 00222 phone sign-up (stored as +222…)", reg.status === 201 && store.User.some((x) => x.phone === "+22246112233")]);
  }

  const worked = results.filter((r) => r.worked);
  origLog("\nID   RESULT      ATTACK");
  for (const r of results) origLog(`${r.id.padEnd(4)} ${r.worked ? "VULNERABLE" : "blocked   "}  ${r.name}  — ${r.detail}`);
  origLog(`\n${worked.length} of ${results.length} round-3 attacks worked.`);
  origLog("\nNORMAL USE");
  for (const [n, ok] of checks) origLog(`${ok ? "ok  " : "FAIL"}  ${n}`);
  process.exit(worked.length || checks.some(([, ok]) => !ok) ? 1 : 0);
}

main().catch((e) => {
  console.log = origLog;
  origLog("harness error", e);
  process.exit(2);
});
