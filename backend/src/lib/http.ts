import mongoose from "mongoose";
import { ZodError } from "zod";
import { connectDB } from "./db";
import { jsonDepthOk } from "./security";

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const ok = (data: unknown, status = 200) => Response.json(data, { status });

type Handler<C> = (req: Request, ctx: C) => Promise<Response>;

/** Wraps a route handler: connects to MongoDB and turns errors into JSON responses. */
export function handle<C>(fn: Handler<C>): Handler<C> {
  return async (req, ctx) => {
    let res: Response;
    try {
      await connectDB();
      res = await fn(req, ctx);
    } catch (e) {
      if (e instanceof HttpError) res = ok({ error: e.message }, e.status);
      else if (e instanceof ZodError) res = ok({ error: "Validation failed", issues: e.issues }, 400);
      else if (e instanceof mongoose.Error.ValidationError) res = ok({ error: e.message }, 400);
      else if (e instanceof mongoose.Error.CastError) res = ok({ error: "Invalid id" }, 400);
      else if ((e as { code?: number })?.code === 11000) res = ok({ error: "Already exists" }, 409);
      else {
        // Details stay in the server log; the client never sees stack traces or internals
        console.error(e);
        res = ok({ error: "Server error" }, 500);
      }
    }
    // API answers depend on who is asking: proxies and CDNs must never cache or share them
    res.headers.set("Cache-Control", "no-store");
    res.headers.set("Vary", "Authorization, Cookie");
    return res;
  };
}

/** Largest JSON body accepted (100 KB): stops memory-exhaustion with huge payloads. */
export const MAX_BODY_BYTES = 100_000;

export async function body<T = Record<string, unknown>>(req: Request, maxBytes = MAX_BODY_BYTES): Promise<T> {
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > maxBytes) throw new HttpError(413, "Request body too large");
  const type = req.headers.get("content-type") ?? "";
  // JSON only: a cross-site HTML form cannot send application/json without a CORS preflight
  if (!type.toLowerCase().startsWith("application/json")) throw new HttpError(415, "Content-Type must be application/json");
  const text = await req.text();
  if (Buffer.byteLength(text) > maxBytes) throw new HttpError(413, "Request body too large");
  if (!jsonDepthOk(text)) throw new HttpError(400, "JSON nested too deeply");
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new HttpError(400, "Invalid JSON body");
  }
}

export const qs = (req: Request) => new URL(req.url).searchParams;

export function paging(p: URLSearchParams) {
  const limit = Math.min(Math.max(Number(p.get("limit")) || 50, 1), 200);
  const page = Math.min(Math.max(Number(p.get("page")) || 1, 1), 1000);
  return { limit, skip: (page - 1) * limit, page };
}

export type IdCtx = { params: Promise<{ id: string }> };
