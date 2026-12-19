import { item } from "@/lib/crud";
import { Agency } from "@/models/directory";

export const { GET, PATCH, DELETE } = item(Agency, { publicFilter: { verified: true }, hide: "-payout -user", adminOnly: ["payout", "user"] });
