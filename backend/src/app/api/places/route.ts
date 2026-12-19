import { collection } from "@/lib/crud";
import { Place } from "@/models/content";

export const { GET, POST } = collection(Place, { filters: ["category", "region", "unesco"], publicFilter: { status: "published" }, geoField: "location", text: true, sort: { "stats.views": -1 } });
