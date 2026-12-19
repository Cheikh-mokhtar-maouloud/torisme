import { Types } from "mongoose";
import { z } from "zod";
import { CONTENT_ROLES, requireRole } from "@/lib/auth";
import { HttpError, body, handle, ok, type IdCtx } from "@/lib/http";
import { Place } from "@/models/content";
import { Agency, Guide, Host, Service } from "@/models/directory";
import { Review } from "@/models/user";
import { audit } from "@/lib/audit";

const TARGETS = { guide: Guide, host: Host, agency: Agency, service: Service } as const;

/** Recompute the average rating of the reviewed item from approved reviews. */
async function refreshRating(targetType: string, targetId: Types.ObjectId) {
  const [agg] = await Review.aggregate([
    { $match: { targetType, targetId, status: "approved" } },
    { $group: { _id: null, avg: { $avg: "$rating" }, n: { $sum: 1 } } },
  ]);
  const avg = Math.round((agg?.avg ?? 0) * 10) / 10;
  const n = agg?.n ?? 0;
  if (targetType === "place") {
    await Place.updateOne({ _id: targetId }, { "stats.ratingAvg": avg, "stats.ratingCount": n });
  } else {
    const M = TARGETS[targetType as keyof typeof TARGETS];
    await (M as typeof Guide).updateOne({ _id: targetId }, { ratingAvg: avg, ratingCount: n });
  }
}

const Input = z.object({ status: z.enum(["approved", "rejected", "pending"]) });

/** Moderation: approve or reject a review. */
export const PATCH = handle(async (req: Request, { params }: IdCtx) => {
  const user = await requireRole(req, CONTENT_ROLES);
  const { id } = await params;
  const { status } = Input.parse(await body(req));
  const own = await Review.findById(id).select("user").lean<{ user: unknown }>();
  if (own && String(own.user) === user.id) throw new HttpError(403, "You cannot moderate your own review");
  await audit(req, user, "moderate", "Review", id, [status]);
  const review = await Review.findByIdAndUpdate(id, { status }, { returnDocument: "after" });
  if (!review) throw new HttpError(404, "Not found");
  await refreshRating(review.targetType, review.targetId);
  return ok(review);
});

export const DELETE = handle(async (req: Request, { params }: IdCtx) => {
  await requireRole(req, CONTENT_ROLES);
  const { id } = await params;
  const review = await Review.findByIdAndDelete(id);
  if (!review) throw new HttpError(404, "Not found");
  await refreshRating(review.targetType, review.targetId);
  return ok({ deleted: true });
});
