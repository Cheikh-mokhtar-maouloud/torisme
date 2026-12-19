import { collection } from "@/lib/crud";
import { Service } from "@/models/directory";

export const { GET, POST } = collection(Service, { filters: ["type", "region", "licensed", "crafts"], publicFilter: { status: "published" }, geoField: "location", text: true });
