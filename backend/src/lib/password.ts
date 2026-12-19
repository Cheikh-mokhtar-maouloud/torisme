import bcrypt from "bcryptjs";
import os from "node:os";
import { HttpError } from "./http";

/**
 * All password hashing and checking goes through here:
 *  - strength rules (length, common passwords, no name/e-mail inside)
 *  - bcrypt reads only the first 72 bytes, so longer passwords are refused (otherwise two
 *    passwords sharing their first 72 bytes would both open the account)
 *  - bcrypt is deliberately slow (~250 ms at cost 12): at most N checks run at once and a short
 *    queue absorbs bursts; beyond that the server answers 503 instead of freezing.
 */
export const BCRYPT_COST = 12;
const MAX_BYTES = 72;
const MAX_PARALLEL = Number(process.env.BCRYPT_CONCURRENCY) || Math.max(2, Math.min(os.cpus().length, 8));
const MAX_QUEUE = 40;

let running = 0;
const queue: (() => void)[] = [];
export const passwordStats = { peak: 0, shed: 0 };

async function slot<T>(fn: () => Promise<T>): Promise<T> {
  if (running >= MAX_PARALLEL) {
    if (queue.length >= MAX_QUEUE) {
      passwordStats.shed++;
      throw new HttpError(503, "Server busy, try again in a moment");
    }
    await new Promise<void>((r) => queue.push(r));
  }
  running++;
  passwordStats.peak = Math.max(passwordStats.peak, running);
  try {
    return await fn();
  } finally {
    running--;
    queue.shift()?.();
  }
}

export const hashPassword = (pw: string) => slot(() => bcrypt.hash(pw, BCRYPT_COST));

// Compared against when the account does not exist, so both cases take the same time
let dummy: string | null = null;
export async function verifyPassword(pw: string, hash?: string | null) {
  if (Buffer.byteLength(pw) > MAX_BYTES) return false; // no stored password can be this long
  dummy ??= bcrypt.hashSync("not-a-real-password", BCRYPT_COST);
  return slot(() => bcrypt.compare(pw, hash ?? dummy!));
}

const COMMON = new Set(
  `123456 1234567 12345678 123456789 1234567890 0123456789 password password1 password12 password123 passw0rd
  motdepasse azerty azertyuiop qwerty qwertyuiop qwerty123 abc123 abcd1234 iloveyou welcome welcome1 admin admin123
  letmein monkey dragon football sunshine princess 111111 000000 123123 654321 987654321 mauritanie mauritania
  nouakchott chinguetti tourisme tourism 22222222 bismillah allahakbar`.split(/\s+/),
);

/** Throws 400 with a clear reason when a password is too weak or too long. */
export function assertStrongPassword(pw: string, ctx: { email?: string; phone?: string; name?: string } = {}) {
  const lower = pw.toLowerCase();
  const fail = (m: string) => {
    throw new HttpError(400, `Weak password: ${m}`);
  };
  if (pw.length < 10) fail("use at least 10 characters");
  if (Buffer.byteLength(pw) > MAX_BYTES) fail(`use at most ${MAX_BYTES} bytes`);
  if (COMMON.has(lower) || COMMON.has(lower.replace(/[^a-z0-9]/g, ""))) fail("this password is too common");
  if (/^(.)\1+$/.test(pw)) fail("do not repeat one character");
  if ("0123456789abcdefghijklmnopqrstuvwxyz".includes(lower) || "9876543210".includes(lower)) fail("do not use a simple sequence");
  if (new Set(pw).size < 5) fail("use more different characters");
  const local = ctx.email?.split("@")[0]?.toLowerCase();
  if (local && local.length >= 3 && lower.includes(local)) fail("do not include your e-mail");
  const digits = ctx.phone?.replace(/\D/g, "");
  if (digits && digits.length >= 6 && pw.includes(digits.slice(-6))) fail("do not include your phone number");
  for (const part of (ctx.name ?? "").toLowerCase().split(/\s+/)) if (part.length >= 4 && lower.includes(part)) fail("do not include your name");
}
