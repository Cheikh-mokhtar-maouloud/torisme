import { item } from "@/lib/crud";
import { InfoPage } from "@/models/content";

export const { GET, PATCH, DELETE } = item(InfoPage, {});
