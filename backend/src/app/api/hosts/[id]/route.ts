import { item } from "@/lib/crud";
import { Host } from "@/models/directory";
import { blurHost } from "@/lib/privacy";

export const { GET, PATCH, DELETE } = item(Host, { publicFilter: { verified: true }, hide: "-payout -user", adminOnly: ["payout", "user"], publicTransform: blurHost });
