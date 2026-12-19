import { item } from "@/lib/crud";
import { Event } from "@/models/content";

export const { GET, PATCH, DELETE } = item(Event, { populate: "place" });
