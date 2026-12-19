import { collection } from "@/lib/crud";
import { Itinerary } from "@/models/content";

export const { GET, POST } = collection(Itinerary, { publicFilter: { status: "published" }, sort: { days: 1 }, populate: "stops.place" });
