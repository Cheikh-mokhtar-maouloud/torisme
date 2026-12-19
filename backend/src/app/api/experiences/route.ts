import { collection } from "@/lib/crud";
import { Experience } from "@/models/content";

export const { GET, POST } = collection(Experience, { filters: ["type"], publicFilter: { status: "published" }, text: true, sort: { createdAt: 1 } });
