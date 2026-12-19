import { collection } from "@/lib/crud";
import { Event } from "@/models/content";

export const { GET, POST } = collection(Event, {
  filters: ["region", "category", "place"],
  publicFilter: { status: "published" },
  geoField: "location",
  text: true,
  sort: { startDate: 1 },
  populate: "place",
  // Upcoming events by default; ?from=&to= (ISO dates) for a calendar range
  customFilter: (p) => {
    const from = p.get("from") ? new Date(p.get("from")!) : new Date();
    const f: Record<string, unknown> = { endDate: { $gte: from } };
    if (p.get("to")) f.startDate = { $lte: new Date(p.get("to")!) };
    return f;
  },
});
