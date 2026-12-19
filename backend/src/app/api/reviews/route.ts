import { z } from "zod";
import { getUser, isStaff, requireUser } from "@/lib/auth";
import { HttpError, body, handle, ok, paging, qs } from "@/lib/http";
import { cleanText, isSafeUrl, limitOrThrow, withLock } from "@/lib/security";
import { Review } from "@/models/user";

/** Reviews show "Sophie M.", never a visitor's full name. */
const publicName = (full: string) => {
  const parts = full.trim().split(/\s+/);
  return parts.length > 1 ? `${parts[0]} ${[...parts[parts.length - 1]][0]}.` : parts[0];
};

/** Public: approved reviews of one target. Staff: ?status=pending for the moderation queue. */
export const GET = handle(async (req: Request) => {
  const p = qs(req);
  const user = await getUser(req);
  const filter: Record<string, unknown> = {};
  if (p.get("targetType")) filter.targetType = p.get("targetType");
  if (p.get("targetId")) filter.targetId = p.get("targetId");
  filter.status = isStaff(user) && p.get("status") ? p.get("status") : "approved";
  if (!isStaff(user) && !filter.targetId) throw new HttpError(400, "targetId is required");
  const { limit, skip, page } = paging(p);
  const [items, total] = await Promise.all([
    Review.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).select(isStaff(user) ? "" : "-user").lean(),
    Review.countDocuments(filter),
  ]);
  return ok({ items, total, page, limit });
});

const Input = z.object({
  targetType: z.enum(["place", "guide", "host", "agency", "service"]),
  targetId: z.string().regex(/^[a-f0-9]{24}$/i),
  rating: z.number().int().min(1).max(5),
  text: z.string().max(2000).transform(cleanText).optional(),
  photos: z.array(z.string().max(500).refine(isSafeUrl, "photos must be https links")).max(6).optional(),
});

/** Visitors submit reviews; they stay hidden until a staff member approves them. */
export const POST = handle(async (req: Request) => {
  const u = await requireUser(req);
  const d = Input.parse(await body(req));
  limitOrThrow(`review:${u.id}`, 20, 24 * 60 * 60_000);
  const review = await withLock(`review:${u.id}`, async () => {
    if (await Review.findOne({ user: u.id, targetType: d.targetType, targetId: d.targetId }).lean())
      throw new HttpError(409, "You already reviewed this");
    return Review.create({ ...d, user: u.id, authorName: publicName(u.name), status: "pending" });
  });
  return ok(review, 201);
});
