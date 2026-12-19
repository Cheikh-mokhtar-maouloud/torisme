import { item } from "@/lib/crud";
import { Road } from "@/models/content";

export const { GET, PATCH, DELETE } = item(Road, {});
