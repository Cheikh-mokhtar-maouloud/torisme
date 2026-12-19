import { item } from "@/lib/crud";
import { Place } from "@/models/content";

export const { GET, PATCH, DELETE } = item(Place, { publicFilter: { status: "published" } });
