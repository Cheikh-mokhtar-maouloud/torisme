import { z } from "zod";
import { SAFETY_ROLES, requireRole } from "@/lib/auth";
import { HttpError, body, handle, ok, type IdCtx } from "@/lib/http";
import { Report } from "@/models/user";
import { audit } from "@/lib/audit";

const Input = z.object({ status: z.enum(["open", "in_progress", "resolved"]) });

export const PATCH = handle(async (req: Request, { params }: IdCtx) => {
  const user = await requireRole(req, SAFETY_ROLES);
  const { id } = await params;
  await audit(req, user, "status", "Report", id);
  const report = await Report.findByIdAndUpdate(id, Input.parse(await body(req)), { returnDocument: "after" });
  if (!report) throw new HttpError(404, "Not found");
  return ok(report);
});
