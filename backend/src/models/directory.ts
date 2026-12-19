import { Schema } from "mongoose";
import { Localized, Point, REGIONS, SafeUrl, model, timestamps } from "./common";

const PAYOUT = { provider: { type: String, enum: ["bankily", "masrvi", "sedad", "bank"] }, account: String };
const rating = { ratingAvg: { type: Number, default: 0 }, ratingCount: { type: Number, default: 0 } };
const contact = { phone: String, whatsapp: String, email: String };

/* ---------- Services: hotels, camps, restaurants, fuel, ATMs, hospitals, artisans ---------- */
export const SERVICE_TYPES = [
  "hotel", "camp", "auberge", "restaurant", "fuel", "atm", "exchange", "hospital",
  "pharmacy", "police", "artisan", "market",
] as const;
const ServiceSchema = new Schema(
  {
    type: { type: String, enum: SERVICE_TYPES, required: true },
    name: { type: Localized, required: true },
    description: Localized,
    region: { type: String, enum: REGIONS, required: true },
    location: { type: Point, required: true },
    ...contact,
    // Handicraft specialties (silver, leather, mats...) for artisans & markets
    crafts: [{ type: String, enum: ["silver", "leather", "mats", "textile", "pottery", "wood", "jewelry"] }],
    priceRange: { type: String, enum: ["$", "$$", "$$$"] },
    licensed: { type: Boolean, default: false },
    licenseNo: String,
    open24h: Boolean,
    ...rating,
    status: { type: String, enum: ["draft", "published"], default: "published" },
  },
  timestamps
);
ServiceSchema.index({ location: "2dsphere" });
ServiceSchema.index({ "name.ar": "text", "name.fr": "text", "name.en": "text" });
export const Service = model("Service", ServiceSchema);

/* ---------- Licensed tourist guides ---------- */
const GuideSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User" },
    name: { type: String, required: true },
    photo: SafeUrl,
    bio: Localized,
    languages: [String],
    regions: [{ type: String, enum: REGIONS }],
    specialties: [String],
    dailyRate: { type: Number, min: 0, max: 1_000_000 },
    ...contact,
    licenseNo: String,
    verified: { type: Boolean, default: false },
    payout: PAYOUT,
    ...rating,
  },
  timestamps
);
export const Guide = model("Guide", GuideSchema);

/* ---------- Licensed agencies & their tours ---------- */
const AgencySchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User" },
    name: { type: String, required: true },
    logo: SafeUrl,
    description: Localized,
    licenseNo: { type: String, required: true, unique: true },
    licenseExpiry: Date,
    verified: { type: Boolean, default: false },
    regions: [{ type: String, enum: REGIONS }],
    ...contact,
    tours: [
      {
        title: Localized,
        description: Localized,
        type: { type: String, enum: ["tour", "iron_ore_train", "adventure", "caravan", "geology", "guetna"], default: "tour" },
        durationDays: Number,
        price: { type: Number, min: 0, max: 10_000_000 },
      },
    ],
    payout: PAYOUT,
    ...rating,
  },
  timestamps
);
export const Agency = model("Agency", AgencySchema);

/* ---------- Nomad host families (tent stays) ---------- */
const HostSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User" },
    familyName: { type: String, required: true },
    description: Localized,
    region: { type: String, enum: REGIONS, required: true },
    // Approximate only — nomad camps move; exact position is shared after booking
    approxLocation: Point,
    capacity: { type: Number, default: 4, min: 1, max: 100 },
    pricePerNight: { type: Number, required: true, min: 0, max: 1_000_000 },
    offerings: [{ type: String, enum: ["meals", "camel_ride", "tea_ceremony", "music_evening", "milking", "stargazing", "dune_walk"] }],
    languages: [String],
    photos: [SafeUrl],
    ...contact,
    verified: { type: Boolean, default: false },
    trainingCompleted: { type: Boolean, default: false },
    payout: PAYOUT,
    ...rating,
  },
  timestamps
);
HostSchema.index({ approxLocation: "2dsphere" });
export const Host = model("Host", HostSchema);
