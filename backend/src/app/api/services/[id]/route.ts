import { item } from "@/lib/crud";
import { Service } from "@/models/directory";

export const { GET, PATCH, DELETE } = item(Service, { publicFilter: { status: "published" } });
