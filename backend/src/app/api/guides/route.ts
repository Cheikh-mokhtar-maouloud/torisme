import { collection } from "@/lib/crud";
import { Guide } from "@/models/directory";

export const { GET, POST } = collection(Guide, {
  filters: ["verified", "regions", "languages"],
  publicFilter: { verified: true },
  hide: "-payout -user",
  adminOnly: ["payout", "user"],
  sort: { ratingAvg: -1 },
});
