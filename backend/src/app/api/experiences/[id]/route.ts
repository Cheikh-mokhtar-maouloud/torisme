import { item } from "@/lib/crud";
import { Experience } from "@/models/content";

export const { GET, PATCH, DELETE } = item(Experience, { publicFilter: { status: "published" } });
