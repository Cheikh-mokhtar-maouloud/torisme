import { requireStaff } from "@/lib/auth";
import { HttpError, handle, ok, paging, qs } from "@/lib/http";
import { AuditLog } from "@/models/user";

/** Administrators only: the history of staff changes (?docId= for one record, ?user= for one employee). */
export const GET = handle(async (req: Request) => {
  const u = await requireStaff(req);
  if (u.role !== "admin") throw new HttpError(403, "Administrators only");
  const p = qs(req);
  const filter: Record<string, unknown> = {};
  if (p.get("docId")) filter.docId = p.get("docId");
  if (p.get("user")) filter.user = p.get("user");
  const { limit, skip, page } = paging(p);
  const [items, total] = await Promise.all([
    AuditLog.find(filter).sort({ at: -1 }).skip(skip).limit(limit).lean(),
    AuditLog.countDocuments(filter),
  ]);
  return ok({ items, total, page, limit });
});
