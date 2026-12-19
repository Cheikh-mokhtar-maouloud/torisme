import { collection } from "@/lib/crud";
import { InfoPage } from "@/models/content";

export const { GET, POST } = collection(InfoPage, { sort: { order: 1 } });
