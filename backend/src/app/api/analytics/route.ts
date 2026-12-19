import { z } from "zod";
import { body, handle, ok } from "@/lib/http";
import { clientIp, limitOrThrow, rateLimit, rlKey } from "@/lib/security";
import { Place } from "@/models/content";
import { Analytics } from "@/models/user";

const Input = z.object({
  type: z.enum(["view", "search"]),
  targetType: z.enum(["place", "event", "experience", "guide", "host", "agency", "service", "itinerary"]).optional(),
  targetId: z.string().regex(/^[a-f0-9]{24}$/i).optional(),
  query: z.string().max(100).optional(),
  nationality: z.string().regex(/^[A-Z]{2}$/, "ISO country code").optional(),
  language: z.enum(["ar", "fr", "en", "es", "zh"]).optional(),
  region: z.string().regex(/^[a-z_]{2,30}$/).optional(),
});

/** Anonymous usage tracking (no personal data) that feeds the ministry statistics. */
export const POST = handle(async (req: Request) => {
  const d = Input.parse(await body(req));
  const ip = clientIp(req);
  limitOrThrow(rlKey("analytics", ip), 120, 10 * 60_000);
  // The same address viewing the same item again within an hour is not counted twice
  if (d.type === "view" && !rateLimit(rlKey("view", ip, d.targetType, d.targetId), 1, 60 * 60_000)) return ok({ ok: true }, 201);
  if (d.type === "search") {
    // Searches feed the ministry dashboard: keep words only (no links, symbols or invisible characters)
    // and count each phrase once per address per day, so one machine cannot push its own text to the top
    const q = (d.query ?? "").replace(/\b(?:https?:\/\/|www\.)\S+/gi, " ").replace(/\S+\.[a-z]{2,}\S*/gi, " ")
      .replace(/[^\p{L}\p{N}\s'-]/gu, " ").replace(/\s+/g, " ").trim().toLowerCase().slice(0, 60);
    if (q.length < 2 || !rateLimit(rlKey("search", ip, q), 1, 24 * 3_600_000)) return ok({ ok: true }, 201);
    d.query = q;
  }
  await Analytics.create(d);
  if (d.type === "view" && d.targetType === "place" && d.targetId) {
    await Place.updateOne({ _id: d.targetId }, { $inc: { "stats.views": 1 } });
  }
  return ok({ ok: true }, 201);
});
