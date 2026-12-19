/**
 * Outgoing notifications (SMS / WhatsApp / push).
 * Plug a local SMS gateway in sendSms(); until SMS_API_URL is set, messages are only logged
 * so the rest of the flow (trip escalation, SOS) can be tested end to end.
 */
/** Operations numbers that receive SOS and overdue-trip escalations (tourism police / gendarmerie desk). */
export const AUTHORITY_NUMBERS = (process.env.AUTHORITY_PHONES ?? "").split(",").filter(Boolean);

export async function sendSms(to: string, text: string) {
  const { maskPhone, rateLimit, stripLinks } = await import("./security");
  const authority = AUTHORITY_NUMBERS.includes(to);
  // A private number receives at most 6 messages a day from the app, whoever triggers them
  if (!authority && !rateLimit(`sms-to:${to.replace(/[^\d+]/g, "")}`, 6, 24 * 3_600_000)) {
    console.warn(`[SMS blocked → ${maskPhone(to)}] daily cap reached`);
    return { delivered: false, simulated: false };
  }
  // The operations desk gets at most N SMS per hour; beyond that, SOS keep arriving in the dashboard
  // and a single "abnormal volume" warning is logged instead of hundreds of texts
  if (authority && !rateLimit(`sms-desk:${to}`, Number(process.env.AUTHORITY_SMS_HOURLY ?? 100), 3_600_000)) {
    console.warn(`[SMS desk cap → ${maskPhone(to)}] abnormal SOS volume: check the dashboard`);
    return { delivered: false, simulated: false };
  }
  text = stripLinks(text).slice(0, 480);
  const url = process.env.SMS_API_URL;
  if (!url) {
    // No SMS provider configured: log that a message WOULD be sent, without the number or the content
    console.log(`[SMS → ${maskPhone(to)}] (${text.length} chars, not sent: SMS_API_URL not set)`);
    if (process.env.SMS_DEBUG_LOG === "true" && process.env.NODE_ENV !== "production") console.log(`[SMS-DEBUG → ${to}] ${text}`);
    return { delivered: false, simulated: true };
  }
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.SMS_API_KEY ?? ""}` },
    body: JSON.stringify({ to, text }),
  });
  return { delivered: r.ok, simulated: false };
}

/** Expo push notification to a device token saved from the mobile app. */
export async function sendPush(token: string | undefined, title: string, body: string, data?: object) {
  if (!token) return;
  await fetch("https://exp.host/--/api/v2/push/send", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ to: token, title, body, data }),
  }).catch((e) => console.error("push failed", e));
}


export const mapsLink = (coords?: number[]) =>
  coords ? `https://maps.google.com/?q=${coords[1]},${coords[0]}` : "(position inconnue)";
