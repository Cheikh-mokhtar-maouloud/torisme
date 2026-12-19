import { requireStaff } from "@/lib/auth";
import { handle, ok, qs } from "@/lib/http";
import { Place } from "@/models/content";
import { Analytics, Booking, Report, Review, Trip, User } from "@/models/user";

/** Ministry dashboard figures. ?days=90 sets the period (default 90 days). */
export const GET = handle(async (req: Request) => {
  const me = await requireStaff(req);
  const days = Math.min(Number(qs(req).get("days")) || 90, 730);
  const since = new Date(Date.now() - days * 86_400_000);

  const [
    topPlaces, topSearches, nationalities, visitsByMonth, visitsByRegion,
    bookings, revenue, trips, openReports, pendingReviews, satisfaction, users,
  ] = await Promise.all([
    Place.find({ status: "published" }).sort({ "stats.views": -1 }).limit(10).select("name region stats").lean(),
    Analytics.aggregate([
      { $match: { type: "search", at: { $gte: since }, query: { $nin: [null, ""] } } },
      { $group: { _id: { $toLower: "$query" }, n: { $sum: 1 } } },
      { $sort: { n: -1 } }, { $limit: 15 },
    ]),
    Analytics.aggregate([
      { $match: { at: { $gte: since }, nationality: { $nin: [null, ""] } } },
      { $group: { _id: "$nationality", n: { $sum: 1 } } },
      { $sort: { n: -1 } }, { $limit: 15 },
    ]),
    Analytics.aggregate([
      { $match: { type: { $in: ["visit", "view"] }, at: { $gte: since } } },
      { $group: { _id: { month: { $dateToString: { format: "%Y-%m", date: "$at" } }, type: "$type" }, n: { $sum: 1 } } },
      { $sort: { "_id.month": 1 } },
    ]),
    Analytics.aggregate([
      { $match: { type: "visit", at: { $gte: since }, region: { $ne: null } } },
      { $group: { _id: "$region", n: { $sum: 1 } } },
      { $sort: { n: -1 } },
    ]),
    Booking.aggregate([{ $match: { createdAt: { $gte: since } } }, { $group: { _id: "$status", n: { $sum: 1 } } }]),
    Booking.aggregate([
      { $match: { "payment.status": "paid", createdAt: { $gte: since } } },
      { $group: { _id: "$payment.provider", amount: { $sum: "$amount" }, n: { $sum: 1 } } },
    ]),
    Trip.aggregate([{ $match: { status: { $in: ["active", "overdue", "escalated"] } } }, { $group: { _id: "$status", n: { $sum: 1 } } }]),
    Report.countDocuments({ status: { $ne: "resolved" }, type: { $ne: "satisfaction" } }),
    Review.countDocuments({ status: "pending" }),
    Report.aggregate([
      { $match: { type: "satisfaction", createdAt: { $gte: since } } },
      { $group: { _id: null, avg: { $avg: "$rating" }, n: { $sum: 1 } } },
    ]),
    User.countDocuments({ role: "tourist" }),
  ]);

  return ok({
    periodDays: days,
    topPlaces, topSearches, nationalities, visitsByMonth, visitsByRegion,
    bookings, trips, openReports, pendingReviews,
    // Money figures are for administrators only
    ...(me.role === "admin" ? { revenue } : {}),
    satisfaction: satisfaction[0] ? { avg: Math.round(satisfaction[0].avg * 10) / 10, n: satisfaction[0].n } : { avg: null, n: 0 },
    users,
  });
});
