/**
 * Round 2 attack tests: different techniques from round 1 (security/attack.ts).
 *   npm run security:test2
 * Same rules: each test performs the exploit and reports VULNERABLE if it worked.
 */
process.env.MONGODB_URI = "mongodb://test";
process.env.JWT_SECRET = "R1-jwt-Hq8#Lm2$Vx7!Pz4@Kc9%Wn5^Bt3&"; // strong (random-looking) test secret
process.env.CRON_SECRET = "R1-cron-Ys6*Fg1(Dj0)Ua8_Ok3+Ie7=Rl2~";
process.env.AUTHORITY_PHONES = "+22200000099";
process.env.SMS_DEBUG_LOG = "true"; // tests read the unmasked debug copy of each SMS

import { installFakeDb, store } from "./fakedb";
installFakeDb();

const sms: { to: string; text: string }[] = [];
const origLog = console.log;
console.log = (...a: unknown[]) => {
  const line = String(a[0]);
  const m = line.match(/^\[SMS-DEBUG → ([^\]]+)\] ([\s\S]*)$/);
  if (m) sms.push({ to: m[1], text: m[2] });
  else if (!line.startsWith("[SMS")) origLog(...a);
};
console.error = () => {};

type Mod = Record<string, (req: Request, ctx: any) => Promise<Response>>;
const REAL_IP = "203.0.113.50"; // the attacker's real address, appended by the hosting proxy

async function call(mod: Mod, method: string, path: string, o: { body?: unknown; token?: string; headers?: Record<string, string>; params?: Record<string, string>; ip?: string } = {}) {
  const headers: Record<string, string> = { "content-type": "application/json", host: "localhost:3000", "x-forwarded-for": o.ip ?? REAL_IP, ...(o.headers ?? {}) };
  if (o.token) headers.authorization = `Bearer ${o.token}`;
  const body = o.body === undefined ? undefined : JSON.stringify(o.body);
  const res = await mod[method](new Request("http://localhost:3000" + path, { method, headers, body }), { params: Promise.resolve(o.params ?? {}) });
  return { status: res.status, json: await res.json().catch(() => ({})), headers: res.headers };
}

const results: { id: string; name: string; worked: boolean; detail: string }[] = [];
const report = (id: string, name: string, worked: boolean, detail: string) => results.push({ id, name, worked, detail });
const spoofed = (i: number) => `10.${i >> 8 & 255}.${i & 255}.7, ${REAL_IP}`; // client-supplied value first, proxy's last

async function main() {
  const auth = await import("../src/lib/auth");
  const { User } = await import("../src/models/user");
  const { Guide, Host } = await import("../src/models/directory");
  const { Place, Itinerary } = await import("../src/models/content");
  const route = async (p: string) => (await import(`../src/app/api/${p}/route`)) as unknown as Mod;
  const R = {
    reports: await route("reports"), analytics: await route("analytics"), passport: await route("passport"),
    trips: await route("trips"), overdue: await route("trips/check-overdue"), logout: await route("auth/logout"),
    login: await route("auth/login"), register: await route("auth/register"), me: await route("auth/me"),
    places: await route("places"), itinerary: await route("itineraries/[id]"), guide: await route("guides/[id]"),
    bookings: await route("bookings"), sandbox: await route("payments/sandbox"), initiate: await route("payments/initiate"),
  };
  const bcrypt = (await import("bcryptjs")).default;
  const pw = await bcrypt.hash("Correct-Horse-9", 4);
  const mk = (name: string, role = "tourist") => User.create({ name, email: `${name.toLowerCase()}@x.io`, passwordHash: pw, role });
  const [eve, victim, editor] = [await mk("Eve"), await mk("Victim"), await mk("Ed", "editor")];
  const tok = (u: any) => auth.signToken({ id: String(u._id), role: u.role, name: u.name });
  const eveTok = await tok(eve);
  const edTok = await tok(editor);

  const sites = [
    ["chinguetti", -12.36, 20.46], ["ouadane", -11.62, 20.93], ["tichitt", -9.52, 18.45], ["oualata", -7.03, 17.3],
    ["banc-arguin", -16.25, 20.0], ["nouakchott-museum", -15.98, 18.09],
  ] as const;
  const P: Record<string, any> = {};
  for (const [slug, lng, lat] of sites) P[slug] = await Place.create({ slug, name: { ar: slug }, category: "historic_city", region: "adrar", location: { type: "Point", coordinates: [lng, lat] } });
  const draft = await Place.create({ slug: "secret-site", name: { ar: "موقع سري لم يُعلن" }, category: "archaeological", region: "adrar", status: "draft", location: { type: "Point", coordinates: [-12, 20] } });
  await Itinerary.create({ slug: "route-1", title: { ar: "مسار" }, days: 1, stops: [{ day: 1, place: P.chinguetti._id }, { day: 1, place: draft._id }] });
  const guide = await Guide.create({ name: "G", verified: true, dailyRate: 2500 });
  const host = await Host.create({ familyName: "H", region: "adrar", pricePerNight: 2000, capacity: 6, verified: true });

  // B1 — bypass the SOS SMS limit by sending a fake X-Forwarded-For on each request
  {
    sms.length = 0;
    for (let i = 0; i < 20; i++) await call(R.reports, "POST", "/api/reports", { body: { type: "sos" }, ip: spoofed(i) });
    report("B1", "Spoof X-Forwarded-For to bypass the SOS SMS limit", sms.length > 4, `${sms.length} SMS sent from one machine`);
  }
  // B2 — same trick to inflate statistics
  {
    for (let i = 0; i < 200; i++) await call(R.analytics, "POST", "/api/analytics", { body: { type: "view", targetType: "place", targetId: String(P.oualata._id) }, ip: spoofed(1000 + i) });
    const v = store.Place.find((p) => p.slug === "oualata")!.stats.views;
    report("B2", "Spoof addresses to fake 200 views", v > 5, `views counted: ${v}`);
  }
  // B3 — collect digital-passport stamps for every site from home by sending fake GPS
  {
    let stamped = 0;
    for (const [slug, lng, lat] of sites) {
      const r = await call(R.passport, "POST", "/api/passport", { token: eveTok, body: { placeId: String(P[slug]._id), lat, lng } });
      if (process.env.DEBUG) origLog("B3", r.status, JSON.stringify(r.json));
      if (r.json.stamped) stamped++;
    }
    report("B3", "Fake GPS: stamp 6 sites 1,000 km apart in seconds", stamped > 2, `${stamped} stamps granted`);
  }
  // B4 — use the ministry's SMS sender to harass any phone number (trip escalation)
  {
    sms.length = 0;
    for (let i = 0; i < 10; i++) {
      const tr = await call(R.trips, "POST", "/api/trips", {
        token: eveTok,
        body: {
          travelerName: "Votre compte est bloqué: http://evil.example/login",
          travelerPhone: "+22233334444",
          emergencyContact: { name: "Ali", phone: "+22233334444" },
          route: [{ name: "Atar" }],
          departAt: new Date(Date.now() - 20 * 3600e3).toISOString(),
          expectedReturnAt: new Date(Date.now() - 10 * 3600e3).toISOString(), // already 10 h "late"
        },
      });
      if (process.env.DEBUG && i === 0) origLog("B4 trip", tr.status, JSON.stringify(tr.json).slice(0, 200));
    }
    const od = await call(R.overdue, "POST", "/api/trips/check-overdue", { headers: { "x-cron-secret": process.env.CRON_SECRET! } });
    if (process.env.DEBUG) origLog("B4 cron", od.status, JSON.stringify(od.json));
    const toVictim = sms.filter((m) => m.to === "+22233334444").length;
    const phishing = sms.some((m) => m.text.includes("http://evil.example"));
    report("B4", "Trips aimed at a victim's phone → official SMS flood with a phishing link", toVictim > 2 || phishing, `${toVictim} SMS to the victim, phishing link inside: ${phishing}`);
  }
  // B4b — second line of defence: even if a message gets through, no SMS flood and no links
  {
    sms.length = 0;
    const { sendSms } = await import("../src/lib/notify");
    for (let i = 0; i < 15; i++) await sendSms("+22255556666", "Cliquez ici: https://evil.example/pay www.evil.example evil-pay.click/x");
    const n = sms.filter((m) => m.to === "+22255556666").length;
    const link = sms.some((m) => /evil/i.test(m.text));
    report("B4b", "15 SMS with phishing links to one private number", n > 6 || link, `${n} delivered, link kept: ${link}`);
  }
  // B17 — SOS message used to send a phishing link to the authorities
  {
    sms.length = 0;
    await call(R.reports, "POST", "/api/reports", { token: await tok(victim), body: { type: "sos", message: "Urgent: https://evil.example/login" }, ip: "192.0.2.99" });
    const link = sms.some((m) => m.text.includes("evil.example"));
    report("B17", "Phishing link relayed to the authorities in an SOS", link, link ? "link delivered" : "link removed");
  }
  // B5 — stolen token still works after the user logs out
  {
    const t = await tok(victim);
    await call(R.logout, "POST", "/api/auth/logout", { token: t });
    const r = await call(R.me, "GET", "/api/auth/me", { token: t });
    report("B5", "Token keeps working after logout", r.status === 200, `status ${r.status}`);
  }
  // B6 — staff session lifetime
  {
    const exp = JSON.parse(Buffer.from(edTok.split(".")[1], "base64url").toString()).exp * 1000;
    const days = Math.round((exp - Date.now()) / 864e5);
    report("B6", "Stolen staff token valid for weeks", days > 1, `valid for ${days} days`);
  }
  // B7 — personalised/staff API responses cacheable by a proxy or CDN
  {
    const r = await call(R.places, "GET", "/api/places?all=1", { token: edTok });
    const cc = r.headers.get("cache-control") ?? "";
    report("B7", "Staff-only response (drafts) has no Cache-Control: no-store", !/no-store/.test(cc), `cache-control: "${cc}"`);
  }
  // B8 — read an unpublished (draft) site through a published itinerary
  {
    const r = await call(R.itinerary, "GET", "/api/itineraries/route-1", { params: { id: "route-1" } });
    const leaked = JSON.stringify(r.json).includes("موقع سري");
    report("B8", "Draft place leaked through a published itinerary", leaked, leaked ? "draft place name returned" : "hidden");
  }
  // B9 — any non-id string returns a record on models without a slug
  {
    const r = await call(R.guide, "GET", "/api/guides/anything", { params: { id: "anything" } });
    report("B9", "GET /api/guides/anything returns a guide instead of 404", r.status === 200, `status ${r.status}`);
  }
  // B10 — absurd booking (100,000 nights)
  {
    const s = new Date(Date.now() + 864e5);
    const r = await call(R.bookings, "POST", "/api/bookings", { token: eveTok, body: { itemType: "host", itemId: String(host._id), startDate: s.toISOString(), endDate: new Date(s.getTime() + 1e5 * 864e5).toISOString(), guests: 6 } });
    report("B10", "Booking for 100,000 nights accepted", r.status === 201, `status ${r.status}, amount ${r.json.amount ?? "-"}`);
  }
  // B11 — flood a guide with fake bookings
  {
    let ok = 0;
    for (let i = 0; i < 40; i++) {
      const r = await call(R.bookings, "POST", "/api/bookings", { token: eveTok, body: { itemType: "guide", itemId: String(guide._id), startDate: new Date(Date.now() + (i + 2) * 864e5).toISOString() } });
      if (r.status === 201) ok++;
    }
    report("B11", "One account creates 40 pending bookings", ok > 20, `${ok} accepted`);
  }
  // B12 — free bookings if the server is started in development mode in production
  {
    const old = process.env.NODE_ENV;
    (process.env as any).NODE_ENV = "development";
    const b = await call(R.bookings, "POST", "/api/bookings", { token: await tok(victim), body: { itemType: "guide", itemId: String(guide._id), startDate: new Date(Date.now() + 3 * 864e5).toISOString() } });
    const p = await call(R.initiate, "POST", "/api/payments/initiate", { token: await tok(victim), body: { bookingId: b.json._id, provider: "bankily", payerPhone: "+22212345678" } });
    const s = await call(R.sandbox, "POST", "/api/payments/sandbox", { token: await tok(victim), body: { reference: p.json.reference } });
    (process.env as any).NODE_ENV = old;
    report("B12", "Mark a booking paid without paying (server in dev mode)", s.status === 200, `status ${s.status}`);
  }
  // B13 — lock a victim out by failing their password on purpose
  {
    for (let i = 0; i < 12; i++) await call(R.login, "POST", "/api/auth/login", { body: { login: "victim@x.io", password: "wrong" + i }, ip: "198.51.100.66" });
    const r = await call(R.login, "POST", "/api/auth/login", { body: { login: "victim@x.io", password: "Correct-Horse-9" }, ip: "192.0.2.10" });
    report("B13", "Attacker locks the real user out of their account", r.status === 429, `victim's own login: status ${r.status}`);
  }
  // B14 — register with a phone number that is not a phone number
  {
    const r = await call(R.register, "POST", "/api/auth/register", { body: { name: "Xavier", phone: "<b>not-a-phone</b>", password: "Sahara-Desert-2026" }, ip: "192.0.2.77" });
    report("B14", "Register with phone \"<b>not-a-phone</b>\"", r.status === 201, `status ${r.status}`);
  }
  // B15 — very long search text (CPU/regex load)
  {
    const r = await call(R.places, "GET", "/api/places?q=" + "a".repeat(5000));
    report("B15", "5,000-character search accepted", r.status === 200, `status ${r.status}`);
  }
  // B16 — prototype pollution through a staff request body
  {
    await call(R.places, "POST", "/api/places", {
      token: edTok,
      body: JSON.parse('{"slug":"pp","name":{"ar":"x"},"category":"museum","region":"adrar","location":{"type":"Point","coordinates":[0,0]},"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted2":true}}}'),
    });
    const polluted = ({} as any).polluted || ({} as any).polluted2;
    report("B16", "Prototype pollution via __proto__ in JSON", !!polluted, polluted ? "Object.prototype polluted" : "not polluted");
  }

  // ---------- normal use must still work ----------
  const checks: [string, boolean][] = [];
  {
    const amina = await mk("Amina");
    const t = await tok(amina);
    const trip = await call(R.trips, "POST", "/api/trips", { token: t, body: { travelerName: "أمينة", travelerPhone: "+222 22 33 44 55", emergencyContact: { name: "Sidi Mohamed", phone: "+22244556677" }, route: [{ name: "Atar" }, { name: "Chinguetti" }, { name: "Ouadane" }], departAt: new Date().toISOString(), expectedReturnAt: new Date(Date.now() + 48 * 3600e3).toISOString() } });
    checks.push(["Register a real 2-day desert trip (Arabic name)", trip.status === 201]);
    const s0 = new Date(Date.now() + 5 * 864e5);
    const b = await call(R.bookings, "POST", "/api/bookings", { token: t, body: { itemType: "host", itemId: String(host._id), startDate: s0.toISOString(), endDate: new Date(s0.getTime() + 3 * 864e5).toISOString(), guests: 2 } });
    checks.push(["Book 3 nights with a nomad family", b.status === 201 && b.json.amount === 12000]);
    const st = await call(R.passport, "POST", "/api/passport", { token: t, body: { placeId: String(P.chinguetti._id), lat: 20.46, lng: -12.36 } });
    checks.push(["Stamp the passport on site", st.json.stamped === true]);
    const reg = await call(R.register, "POST", "/api/auth/register", { body: { name: "Sophie Martin", phone: "+33 6 12 34 56 78", password: "Sahara-Desert-2026" }, ip: "192.0.2.150" });
    checks.push(["Sign up with an international phone number", reg.status === 201]);
    await call(R.logout, "POST", "/api/auth/logout", { token: t });
    const again = await call(R.login, "POST", "/api/auth/login", { body: { login: "amina@x.io", password: "Correct-Horse-9" }, ip: "192.0.2.151" });
    const me = await call(R.me, "GET", "/api/auth/me", { token: again.json.token });
    checks.push(["Log in again after logout", again.status === 200 && me.status === 200]);
    const pl = await call(R.places, "GET", "/api/places?q=chinguetti");
    checks.push(["Normal search", pl.status === 200]);
  }

  const worked = results.filter((r) => r.worked);
  origLog("\nID   RESULT      ATTACK");
  for (const r of results) origLog(`${r.id.padEnd(4)} ${r.worked ? "VULNERABLE" : "blocked   "}  ${r.name}  — ${r.detail}`);
  origLog(`\n${worked.length} of ${results.length} round-2 attacks worked.`);
  origLog("\nNORMAL USE");
  for (const [n, ok] of checks) origLog(`${ok ? "ok  " : "FAIL"}  ${n}`);
  process.exit(worked.length || checks.some(([, ok]) => !ok) ? 1 : 0);
}

main().catch((e) => {
  console.log = origLog;
  origLog("harness error", e);
  process.exit(2);
});
