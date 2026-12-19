import { collection } from "@/lib/crud";
import { Host } from "@/models/directory";
import { blurHost } from "@/lib/privacy";

export const { GET, POST } = collection(Host, {
  filters: ["region", "verified", "offerings"],
  publicFilter: { verified: true },
  hide: "-payout -user",
  adminOnly: ["payout", "user"], publicTransform: blurHost,
  geoField: "approxLocation",
  sort: { ratingAvg: -1 },
});
