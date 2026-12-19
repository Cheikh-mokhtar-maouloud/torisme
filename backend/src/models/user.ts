import { Schema } from "mongoose";
import { Point, REGIONS, SafeUrl, model, timestamps } from "./common";

/* ---------- Users (tourists, staff, guides, agencies, hosts) ---------- */
const UserSchema = new Schema(
  {
    name: { type: String, required: true },
    email: { type: String, unique: true, sparse: true, lowercase: true, trim: true },
    phone: { type: String, unique: true, sparse: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ["admin", "editor", "operator", "tourist", "guide", "agency", "host"], default: "tourist" },
    nationality: String,
    language: { type: String, enum: ["ar", "fr", "en", "es", "zh"], default: "ar" },
    emergencyContact: { name: String, phone: String },
    pushToken: String,
    // Increased on logout / password change: every token issued before becomes invalid
    sessionVersion: { type: Number, default: 0 },
    // Two-factor sign-in (authenticator app). The secret is never returned by the API.
    mfaEnabled: { type: Boolean, default: false },
    mfaSecret: { type: String, select: false },
    mfaPendingSecret: { type: String, select: false },
    mfaLastStep: { type: Number, default: -1, select: false },
    passportStamps: [{ place: { type: Schema.Types.ObjectId, ref: "Place" }, at: Date, _id: false }],
  },
  timestamps
);
export const User = model("User", UserSchema);

/* ---------- Bookings & payments ---------- */
export const PAYMENT_PROVIDERS = ["bankily", "masrvi", "sedad", "card"] as const;
const BookingSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    itemType: { type: String, enum: ["guide", "host", "tour"], required: true },
    itemId: { type: Schema.Types.ObjectId, required: true },
    tourId: Schema.Types.ObjectId, // tour sub-document id when itemType === "tour"
    startDate: { type: Date, required: true },
    endDate: Date,
    guests: { type: Number, default: 1 },
    amount: { type: Number, required: true },
    currency: { type: String, default: "MRU" },
    note: String,
    status: { type: String, enum: ["pending", "confirmed", "cancelled", "completed"], default: "pending" },
    payment: {
      provider: { type: String, enum: PAYMENT_PROVIDERS },
      reference: String,
      status: { type: String, enum: ["unpaid", "pending", "paid", "failed", "refund_requested", "refunded"], default: "unpaid" },
      paidAt: Date,
    },
  },
  timestamps
);
export const Booking = model("Booking", BookingSchema);

/* ---------- Desert trip registration (safety) ---------- */
const TripSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User" },
    travelerName: { type: String, required: true },
    travelerPhone: { type: String, required: true },
    nationality: String,
    people: { type: Number, default: 1 },
    vehicle: { description: String, plate: String },
    guideName: String,
    emergencyContact: { name: { type: String, required: true }, phone: { type: String, required: true } },
    route: [{ name: String, location: Point, _id: false }],
    departAt: { type: Date, required: true },
    expectedReturnAt: { type: Date, required: true },
    status: { type: String, enum: ["active", "overdue", "escalated", "completed", "cancelled"], default: "active" },
    lastKnown: { location: Point, at: Date },
    checkIns: [{ location: Point, at: Date, note: String, _id: false }],
    // Escalation ladder: traveler → emergency contact → authorities
    alerts: [{ level: { type: String, enum: ["traveler", "contact", "authorities"] }, at: Date, _id: false }],
    completedAt: Date,
    selfReportedSafeAt: Date,
    // Personal data (phones, GPS track) is deleted automatically 90 days after the trip ends
    purgeAt: Date,
  },
  timestamps
);
TripSchema.index({ status: 1, expectedReturnAt: 1 });
TripSchema.index({ purgeAt: 1 }, { expireAfterSeconds: 0 });
TripSchema.pre("save", function () {
  const end = this.completedAt ?? this.expectedReturnAt;
  if (end) this.purgeAt = new Date(new Date(end).getTime() + 90 * 86_400_000);
});
export const Trip = model("Trip", TripSchema);

/* ---------- Visitor reviews (moderated) ---------- */
const ReviewSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    authorName: String,
    targetType: { type: String, enum: ["place", "guide", "host", "agency", "service"], required: true },
    targetId: { type: Schema.Types.ObjectId, required: true },
    rating: { type: Number, min: 1, max: 5, required: true },
    text: String,
    photos: [SafeUrl],
    status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending" },
  },
  timestamps
);
ReviewSchema.index({ targetType: 1, targetId: 1, status: 1 });
ReviewSchema.index({ user: 1, targetType: 1, targetId: 1 }, { unique: true });
export const Review = model("Review", ReviewSchema);

/* ---------- Reports: problems, satisfaction surveys, SOS ---------- */
const ReportSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User" },
    type: { type: String, enum: ["sos", "road_closed", "site_maintenance", "safety", "satisfaction", "other"], required: true },
    message: String,
    rating: { type: Number, min: 1, max: 5 },
    region: { type: String, enum: REGIONS },
    place: { type: Schema.Types.ObjectId, ref: "Place" },
    location: Point,
    contactPhone: String,
    status: { type: String, enum: ["open", "in_progress", "resolved"], default: "open" },
  },
  timestamps
);
// Reports (including SOS positions) are deleted automatically after one year
ReportSchema.add({ purgeAt: { type: Date, default: () => new Date(Date.now() + 365 * 86_400_000) } });
ReportSchema.index({ purgeAt: 1 }, { expireAfterSeconds: 0 });
export const Report = model("Report", ReportSchema);

/* ---------- Anonymous analytics (views, searches) for ministry statistics ---------- */
const AnalyticsSchema = new Schema({
  type: { type: String, enum: ["view", "search", "visit"], required: true },
  targetType: String,
  targetId: Schema.Types.ObjectId,
  query: String,
  nationality: String,
  language: String,
  region: String,
  at: { type: Date, default: Date.now },
});
AnalyticsSchema.index({ type: 1, at: -1 });
export const Analytics = model("Analytics", AnalyticsSchema);

/* ---------- Audit trail: every change made by ministry staff (who, what, when, from where) ---------- */
const AuditSchema = new Schema({
  user: { type: String, required: true },
  userName: String,
  role: String,
  action: { type: String, enum: ["create", "update", "delete", "moderate", "status"], required: true },
  model: { type: String, required: true },
  docId: String,
  fields: [String],
  ip: String,
  at: { type: Date, default: Date.now },
});
AuditSchema.index({ at: -1 });
AuditSchema.index({ docId: 1, at: -1 });
export const AuditLog = model("AuditLog", AuditSchema);
