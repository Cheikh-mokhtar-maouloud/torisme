import { item } from "@/lib/crud";
import { Guide } from "@/models/directory";

export const { GET, PATCH, DELETE } = item(Guide, { publicFilter: { verified: true }, hide: "-payout -user", adminOnly: ["payout", "user"] });
