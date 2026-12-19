import { clientIp } from "./security";
import type { SessionUser } from "./auth";

type Action = "create" | "update" | "delete" | "moderate" | "status";

/** Records a staff change. Never blocks the request: a failure to log is reported but not fatal. */
export async function audit(req: Request, user: SessionUser, action: Action, model: string, docId: unknown, fields: string[] = []) {
  try {
    const { AuditLog } = await import("@/models/user");
    await AuditLog.create({ user: user.id, userName: user.name, role: user.role, action, model, docId: String(docId ?? ""), fields, ip: clientIp(req) });
  } catch (e) {
    console.error("audit log failed", e);
  }
}
