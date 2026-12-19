import { collection } from "@/lib/crud";
import { Road } from "@/models/content";

export const { GET, POST } = collection(Road, { filters: ["surface", "condition", "coverage"], sort: { updatedAt: -1 } });
