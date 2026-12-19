import { collection } from "@/lib/crud";
import { Agency } from "@/models/directory";

export const { GET, POST } = collection(Agency, {
  filters: ["verified", "regions", "licenseNo"],
  publicFilter: { verified: true },
  hide: "-payout -user",
  adminOnly: ["payout", "user"],
  sort: { ratingAvg: -1 },
});
