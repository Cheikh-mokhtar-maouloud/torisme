import mongoose, { Schema } from "mongoose";
import { isSafeUrl, validLngLat } from "@/lib/security";

/** Text stored in the three app languages. */
export const Localized = new Schema(
  { ar: { type: String, default: "" }, fr: { type: String, default: "" }, en: { type: String, default: "" } },
  { _id: false }
);

/** GeoJSON point — coordinates are [longitude, latitude]. */
export const Point = new Schema(
  {
    type: { type: String, enum: ["Point"], default: "Point" },
    coordinates: {
      type: [Number],
      required: true,
      validate: { validator: validLngLat, message: "coordinates must be [longitude (-180..180), latitude (-90..90)]" },
    },
  },
  { _id: false }
);

/** The 15 wilayas of Mauritania (codes used across the app). */
export const REGIONS = [
  "nouakchott_nord", "nouakchott_ouest", "nouakchott_sud", "adrar", "tagant",
  "dakhlet_nouadhibou", "inchiri", "tiris_zemmour", "hodh_ech_chargui", "hodh_el_gharbi",
  "assaba", "brakna", "trarza", "gorgol", "guidimaka",
] as const;

export function model<T>(name: string, schema: Schema<T>) {
  return (mongoose.models[name] as mongoose.Model<T>) || mongoose.model<T>(name, schema);
}

export const timestamps = { timestamps: true } as const;

/** A link to an image/audio file: https or a file served by this API only (no javascript:, data:, http:). */
export const SafeUrl = {
  type: String,
  validate: { validator: (v: string) => v == null || v === "" || isSafeUrl(v), message: "URL must start with https://" },
};
