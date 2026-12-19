import { collection } from "@/lib/crud";
import { Alert } from "@/models/content";

export const { GET, POST } = collection(Alert, {
  filters: ["type", "severity"],
  sort: { startsAt: -1 },
  // Public readers only see alerts that are currently in force; ?region= narrows them
  customFilter: (p, user) => {
    const now = new Date();
    const f: Record<string, unknown> =
      user && ["admin", "editor", "operator"].includes(user.role) && p.get("all") === "1"
        ? {}
        : { active: true, startsAt: { $lte: now }, $or: [{ endsAt: null }, { endsAt: { $gte: now } }] };
    if (p.get("region")) f.$and = [{ $or: [{ regions: p.get("region") }, { regions: { $size: 0 } }] }];
    return f;
  },
});
