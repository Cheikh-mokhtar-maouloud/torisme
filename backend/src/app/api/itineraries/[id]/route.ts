import { item } from "@/lib/crud";
import { Itinerary } from "@/models/content";

export const { GET, PATCH, DELETE } = item(Itinerary, { publicFilter: { status: "published" }, populate: "stops.place" });
