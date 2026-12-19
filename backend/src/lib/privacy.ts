/**
 * Nomad families live in their tents: the public only sees a position rounded to 0.1° (about 10 km),
 * enough to plan a trip; the exact place is shared by the family after a confirmed booking.
 */
export function blurHost<T extends { approxLocation?: { coordinates?: number[] } }>(h: T): T {
  const c = h.approxLocation?.coordinates;
  if (!c) return h;
  return { ...h, approxLocation: { ...h.approxLocation, coordinates: c.map((x) => Math.round(x * 10) / 10) } };
}
