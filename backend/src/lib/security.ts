import { timingSafeEqual } from "node:crypto";
import { HttpError } from "./http";

/* ---------------- Secrets ---------------- */

/** Placeholder values shipped in .env.example: a server must never run with them. */
const PLACEHOLDERS = ["change-me-to-a-long-random-string", "change-me-too", "changeme", "secret", "password"];

/**
 * Returns a secret from the environment, or throws if it is missing, a known placeholder,
 * or shorter than 32 characters. Generate one with:  openssl rand -base64 48
 */
export function strongSecret(name: string): string {
  const v = process.env[name] ?? "";
  // Length alone is not enough ("aaaa…" is long but guessable): require many different characters
  if (v.length < 32 || PLACEHOLDERS.includes(v.toLowerCase()) || new Set(v).size < 16) {
    throw new Error(`${name} is missing or weak: set a random value of 32+ characters (openssl rand -base64 48)`);
  }
  return v;
}

/** Constant-time string comparison (prevents guessing a secret byte by byte from response times). */
export function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/* ---------------- Rate limiting ---------------- */

type Bucket = { hits: number[] };
const g = globalThis as unknown as { _rl?: Map<string, Bucket> };
const buckets = (g._rl ??= new Map());

/**
 * Sliding-window limiter kept in memory. Fine for one server; with several instances
 * behind a load balancer, move it to Redis (same interface).
 */
const MAX_KEYS = 50_000;

/** Stores a bucket as most-recently used, evicting the oldest ones so memory stays bounded. */
function touch(key: string, b: Bucket) {
  buckets.delete(key);
  buckets.set(key, b);
  if (buckets.size > MAX_KEYS) {
    let drop = Math.ceil(MAX_KEYS / 10);
    for (const k of buckets.keys()) {
      if (drop-- <= 0) break;
      buckets.delete(k);
    }
  }
}

export function rateLimit(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const b = buckets.get(key) ?? { hits: [] };
  b.hits = b.hits.filter((t: number) => now - t < windowMs);
  if (b.hits.length >= max) {
    touch(key, b);
    return false;
  }
  b.hits.push(now);
  touch(key, b);
  return true;
}

export function limitOrThrow(key: string, max: number, windowMs: number) {
  if (!rateLimit(key, max, windowMs)) throw new HttpError(429, "Too many requests, try again later");
}

/**
 * Client address that the visitor CANNOT forge.
 * The first X-Forwarded-For entries are whatever the client sent; only the entries appended by our own
 * proxies are trustworthy. So we take the entry TRUSTED_PROXY_HOPS from the right (default 1 = the
 * hosting proxy). On a platform that sets its own header (e.g. Vercel: x-vercel-forwarded-for,
 * nginx: x-real-ip with proxy_set_header), set CLIENT_IP_HEADER to that header instead.
 * TRUST_PROXY=false when the app is exposed directly (no proxy): headers are then ignored.
 */
export function clientIp(req: Request) {
  if (process.env.TRUST_PROXY === "false") return "direct";
  const own = process.env.CLIENT_IP_HEADER;
  if (own) return req.headers.get(own)?.split(",")[0].trim() || "unknown";
  const hops = Math.max(1, Number(process.env.TRUSTED_PROXY_HOPS) || 1);
  const parts = (req.headers.get("x-forwarded-for") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return parts.length >= hops ? parts[parts.length - hops] : "unknown";
}

/** Builds a limiter key from parts so user text can never collide with another key ("a:b" + "c" ≠ "a" + "b:c"). */
export const rlKey = (...parts: (string | number | undefined | null)[]) => parts.map((p) => encodeURIComponent(String(p ?? ""))).join("|");

/** Counts without adding a hit: used to block after N FAILED attempts only. */
export function isLimited(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const b = buckets.get(key);
  return !!b && b.hits.filter((t: number) => now - t < windowMs).length >= max;
}
export function addHit(key: string) {
  const b = buckets.get(key) ?? { hits: [] };
  b.hits.push(Date.now());
  touch(key, b);
}
export const clearHits = (key: string) => buckets.delete(key);

/** Removes links from user-written text before it is sent by SMS from the ministry's number (anti-phishing). */
export const stripLinks = (t: string) =>
  t.replace(/\b(?:https?:\/\/|www\.)\S+/gi, "[lien supprimé]").replace(/\b[a-z0-9-]+\.(?:com|net|org|info|xyz|top|io|me|ly|link|click|site|online)\b\S*/gi, "[lien supprimé]");

/** Phone number: optional +, 6–15 digits (spaces and dashes allowed in input). */
export const PHONE_RE = /^\+?[0-9][0-9 \-]{5,19}$/;
/** Names: letters of any script, digits, spaces and simple punctuation; no markup, links,
 *  control characters or invisible format characters (RTL override, zero-width…) used for spoofing. */
export const SAFE_NAME_RE = /^[^<>{}\[\]\\/@:;=`|\p{Cc}\p{Cf}]{2,80}$/u;

/** Removes control and invisible format characters (bidi overrides, zero-width) from free text. */
export const cleanText = (t: string) => t.replace(/[\p{Cf}\p{Cc}]/gu, (c) => (c === "\n" ? c : "")).trim();

/** Phone in one canonical form: "00222 22-33" → "+2222233". Same number = same account. */
export const normalizePhone = (p: string) => p.trim().replace(/[\s-]/g, "").replace(/^00/, "+");

/** Masks a phone number for logs: +222****66 */
export const maskPhone = (p: string) => (p.length > 6 ? p.slice(0, 4) + "*".repeat(p.length - 6) + p.slice(-2) : "***");

/* ---------------- Per-key locks (race conditions) ---------------- */

const lg = globalThis as unknown as { _locks?: Map<string, Promise<unknown>> };
const locks = (lg._locks ??= new Map());

/**
 * Runs fn after any other call holding the same key has finished: two simultaneous requests
 * from one account (stamp, booking, trip) are handled one after the other, so a limit checked
 * inside fn cannot be passed by sending requests at the same instant.
 * One server process only; with several instances use a Redis lock or a database transaction.
 */
export async function withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = locks.get(key) ?? Promise.resolve();
  let release!: () => void;
  const mine = new Promise<void>((r) => (release = r));
  const chain = prev.then(() => mine);
  locks.set(key, chain);
  await prev.catch(() => {});
  try {
    return await fn();
  } finally {
    release();
    if (locks.get(key) === chain) locks.delete(key);
  }
}

/** Rejects JSON nested deeper than maxDepth before parsing it (stack-exhaustion attacks). */
export function jsonDepthOk(text: string, maxDepth = 32) {
  let depth = 0;
  let inStr = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inStr) {
      if (c === "\\") i++;
      else if (c === '"') inStr = false;
    } else if (c === '"') inStr = true;
    else if (c === "{" || c === "[") {
      if (++depth > maxDepth) return false;
    } else if (c === "}" || c === "]") depth--;
  }
  return true;
}

/* ---------------- Cross-site requests (CSRF) ---------------- */

/** True when a state-changing request comes from another website (Origin or Sec-Fetch-Site). */
export function isCrossSite(req: Request) {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") return false;
  const site = req.headers.get("sec-fetch-site");
  if (site === "cross-site") return true;
  const origin = req.headers.get("origin");
  if (!origin) return false;
  try {
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? new URL(req.url).host;
    return new URL(origin).host !== host;
  } catch {
    return true;
  }
}

/* ---------------- Input checks ---------------- */

/** Only https links (or files served by this API) may be stored for images, audio and photos. */
export const isSafeUrl = (u: unknown) => typeof u === "string" && (/^https:\/\/[^\s]+$/i.test(u) || /^\/[^\s/][^\s]*$/.test(u));

export const validLngLat = (c: unknown) =>
  Array.isArray(c) && c.length === 2 && c.every((n) => typeof n === "number" && Number.isFinite(n)) &&
  Math.abs(c[0] as number) <= 180 && Math.abs(c[1] as number) <= 90;

/** Removes MongoDB operators ($…) and dotted keys from a request body before it reaches an update. */
export function stripOperators<T>(v: T): T {
  if (Array.isArray(v)) return v.map(stripOperators) as T;
  if (v && typeof v === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) {
      if (k.startsWith("$") || k.includes(".") || k === "__proto__" || k === "constructor") continue;
      out[k] = stripOperators(x);
    }
    return out as T;
  }
  return v;
}
