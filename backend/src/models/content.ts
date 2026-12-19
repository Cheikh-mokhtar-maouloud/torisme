import { Schema } from "mongoose";
import { Localized, Point, REGIONS, SafeUrl, model, timestamps } from "./common";

const Media = new Schema({ url: SafeUrl, caption: Localized }, { _id: false });

/* ---------- Tourist & historical places ---------- */
export const PLACE_CATEGORIES = [
  "historic_city", "archaeological", "nature_reserve", "desert_oasis", "beach",
  "museum", "mosque_manuscripts", "geological", "market",
] as const;

const PlaceSchema = new Schema(
  {
    slug: { type: String, required: true, unique: true },
    name: { type: Localized, required: true },
    summary: Localized,
    description: Localized,
    category: { type: String, enum: PLACE_CATEGORIES, required: true },
    region: { type: String, enum: REGIONS, required: true },
    location: { type: Point, required: true },
    images: [Media],
    openingHours: Localized,
    entryFee: { amount: { type: Number, min: 0 }, currency: { type: String, default: "MRU" }, note: Localized },
    bestTimeToVisit: Localized,
    access: {
      roadType: { type: String, enum: ["paved", "track", "sand", "mixed"] },
      needs4x4: Boolean,
      from: Localized,
      distanceKm: Number,
    },
    // Simplified scientific explanation (geological sites)
    science: Localized,
    // Audio guide per language: played when the visitor arrives
    audioGuide: [{ lang: { type: String, enum: ["ar", "fr", "en", "es", "zh"] }, url: SafeUrl, _id: false }],
    unesco: { type: Boolean, default: false },
    tags: [String],
    status: { type: String, enum: ["draft", "published"], default: "published" },
    stats: { views: { type: Number, default: 0 }, ratingAvg: { type: Number, default: 0 }, ratingCount: { type: Number, default: 0 } },
  },
  timestamps
);
PlaceSchema.index({ location: "2dsphere" });
PlaceSchema.index({ "name.ar": "text", "name.fr": "text", "name.en": "text", tags: "text" });
export const Place = model("Place", PlaceSchema);

/* ---------- Events ---------- */
const EventSchema = new Schema(
  {
    title: { type: Localized, required: true },
    description: Localized,
    category: { type: String, enum: ["festival", "cultural", "music", "religious", "sport", "seasonal", "exhibition"], default: "cultural" },
    region: { type: String, enum: REGIONS, required: true },
    place: { type: Schema.Types.ObjectId, ref: "Place" },
    location: Point,
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    images: [Media],
    organizer: String,
    official: { type: Boolean, default: true },
    status: { type: String, enum: ["draft", "published", "cancelled"], default: "published" },
  },
  timestamps
);
EventSchema.index({ startDate: 1, region: 1 });
EventSchema.index({ "title.ar": "text", "title.fr": "text", "title.en": "text" });
export const Event = model("Event", EventSchema);

/* ---------- Mauritanian experiences (iron-ore train, guetna, nomad stays, adventures, geology) ---------- */
const EXPERIENCE_TYPES = ["iron_ore_train", "guetna", "nomad_stay", "adventure", "geology", "caravan"] as const;
const ExperienceSchema = new Schema(
  {
    slug: { type: String, required: true, unique: true },
    type: { type: String, enum: EXPERIENCE_TYPES, required: true },
    title: { type: Localized, required: true },
    summary: Localized,
    // Free sections: "how to ride", "stations", "what to bring", etc.
    sections: [{ title: Localized, body: Localized, _id: false }],
    checklist: [Localized],
    warnings: [Localized],
    // Seasonal experiences (guetna) are only highlighted between these months (1-12)
    season: { startMonth: Number, endMonth: Number },
    regions: [{ type: String, enum: REGIONS }],
    stops: [{ name: Localized, location: Point, _id: false }],
    priceFrom: Number,
    images: [Media],
    status: { type: String, enum: ["draft", "published"], default: "published" },
  },
  timestamps
);
ExperienceSchema.index({ "title.ar": "text", "title.fr": "text", "title.en": "text" });
export const Experience = model("Experience", ExperienceSchema);

/* ---------- Ready-made itineraries ---------- */
const ItinerarySchema = new Schema(
  {
    slug: { type: String, required: true, unique: true },
    title: { type: Localized, required: true },
    summary: Localized,
    days: { type: Number, required: true },
    totalKm: Number,
    stops: [{ day: Number, place: { type: Schema.Types.ObjectId, ref: "Place" }, note: Localized, _id: false }],
    status: { type: String, enum: ["draft", "published"], default: "published" },
  },
  timestamps
);
export const Itinerary = model("Itinerary", ItinerarySchema);

/* ---------- Practical info (visa, currency, customs, dress, emergency numbers) ---------- */
const InfoPageSchema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    icon: String,
    order: { type: Number, default: 0 },
    title: { type: Localized, required: true },
    body: Localized,
  },
  timestamps
);
export const InfoPage = model("InfoPage", InfoPageSchema);

/* ---------- Official alerts (weather, sandstorms, closures) ---------- */
const AlertSchema = new Schema(
  {
    type: { type: String, enum: ["weather", "sandstorm", "closure", "security", "general"], default: "general" },
    severity: { type: String, enum: ["info", "warning", "danger"], default: "info" },
    title: { type: Localized, required: true },
    body: Localized,
    regions: [{ type: String, enum: REGIONS }],
    startsAt: { type: Date, default: Date.now },
    endsAt: Date,
    active: { type: Boolean, default: true },
  },
  timestamps
);
export const Alert = model("Alert", AlertSchema);

/* ---------- Desert roads: surface, condition, fuel gaps, network coverage ---------- */
const RoadSchema = new Schema(
  {
    name: { type: Localized, required: true },
    from: Localized,
    to: Localized,
    surface: { type: String, enum: ["paved", "track", "sand", "mixed"], required: true },
    condition: { type: String, enum: ["good", "fair", "poor", "closed"], default: "good" },
    lengthKm: Number,
    maxKmWithoutFuel: Number,
    coverage: { type: String, enum: ["none", "partial", "good"], default: "partial" },
    geometry: {
      type: { type: String, enum: ["LineString"], default: "LineString" },
      coordinates: { type: [[Number]], default: [] },
    },
    notes: Localized,
    source: { type: String, enum: ["ministry", "user"], default: "ministry" },
  },
  timestamps
);
export const Road = model("Road", RoadSchema);
