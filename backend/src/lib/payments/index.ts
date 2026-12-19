/**
 * Payment adapters for local mobile-money apps (Bankily, Masrvi, Sedad) and international cards.
 *
 * Each bank gives its merchant API (endpoints, signatures, callback format) only after a merchant
 * agreement is signed, so the HTTP calls below follow a common "initiate → customer confirms in app →
 * bank calls our callback" pattern. Adjust `initiate` / `parseCallback` per provider once the
 * official documentation is received. While the env vars are empty, the provider runs in
 * SANDBOX mode: the payment is created as pending and can be confirmed via /api/payments/sandbox.
 */
import { createHmac } from "node:crypto";
import { safeEqual } from "../security";

export type ProviderId = "bankily" | "masrvi" | "sedad" | "card";

export type InitiateInput = { reference: string; amount: number; currency: string; payerPhone?: string; description: string };
export type InitiateResult = {
  status: "pending" | "paid" | "failed";
  providerRef?: string;
  /** Shown to the user, e.g. "Confirm the payment in your Bankily app". */
  instructions?: string;
  /** For card payments: hosted checkout page. */
  redirectUrl?: string;
  sandbox: boolean;
};
export type CallbackResult = { reference: string; paid: boolean; amount?: number; currency?: string };

function cfg(id: ProviderId) {
  const P = id.toUpperCase();
  return {
    url: process.env[`${P}_API_URL`],
    merchant: process.env[`${P}_MERCHANT_ID`],
    key: process.env[`${P}_API_KEY`] ?? process.env.CARD_PROVIDER_SECRET_KEY,
  };
}

/** Test payments exist only when PAYMENTS_SANDBOX=true AND the provider is not configured. Never in production. */
export const sandboxEnabled = () => process.env.PAYMENTS_SANDBOX === "true" && process.env.NODE_ENV !== "production";
export const isSandbox = (id: ProviderId) => !cfg(id).url && sandboxEnabled();

const LABEL: Record<ProviderId, string> = { bankily: "Bankily", masrvi: "Masrvi", sedad: "Sedad", card: "carte bancaire" };

export async function initiatePayment(id: ProviderId, input: InitiateInput): Promise<InitiateResult> {
  const c = cfg(id);
  if (!c.url) {
    if (!sandboxEnabled()) return { status: "failed", sandbox: false, instructions: "Payment provider not configured" };
    return {
      status: "pending",
      sandbox: true,
      instructions: `[SANDBOX] Paiement ${LABEL[id]} simulé — réf. ${input.reference}`,
    };
  }
  const r = await fetch(`${c.url}/payments`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${c.key}` },
    body: JSON.stringify({
      merchantId: c.merchant,
      reference: input.reference,
      amount: input.amount,
      currency: input.currency,
      phone: input.payerPhone,
      description: input.description,
    }),
  });
  if (!r.ok) return { status: "failed", sandbox: false };
  const data = (await r.json()) as { id?: string; checkoutUrl?: string };
  return {
    status: "pending",
    sandbox: false,
    providerRef: data.id,
    redirectUrl: data.checkoutUrl,
    instructions: id === "card" ? undefined : `Confirmez le paiement dans votre application ${LABEL[id]}.`,
  };
}

/**
 * Parse and AUTHENTICATE the bank's server-to-server notification.
 * Expected: header `x-signature` = hex HMAC-SHA256 of the raw body, keyed with the provider's
 * webhook secret (`<PROVIDER>_WEBHOOK_SECRET`, falling back to the API key). Adapt the header
 * name / encoding to each bank's documentation, but keep the HMAC + constant-time check.
 */
export async function parseCallback(id: ProviderId, req: Request): Promise<CallbackResult | null> {
  const c = cfg(id);
  if (!c.url) return null;
  const key = process.env[`${id.toUpperCase()}_WEBHOOK_SECRET`] ?? c.key;
  if (!key) return null;
  const raw = await req.text();
  if (raw.length > 20_000) return null;
  const sig = (req.headers.get("x-signature") ?? "").toLowerCase();
  const expected = createHmac("sha256", key).update(raw).digest("hex");
  if (!safeEqual(sig, expected)) return null;
  let data: { reference?: string; status?: string; amount?: number | string; currency?: string };
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data.reference) return null;
  return {
    reference: String(data.reference),
    paid: data.status === "SUCCESS" || data.status === "paid",
    amount: data.amount === undefined ? undefined : Number(data.amount),
    currency: data.currency,
  };
}
