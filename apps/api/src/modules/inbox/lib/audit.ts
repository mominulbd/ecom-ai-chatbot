import { auditLogs, type Tx } from "@ecom/db";
import type { RequestContext } from "../../../common/request-context.js";

export interface AuditEntry {
  action: string;
  targetType: string;
  targetId: string;
  diff?: Record<string, unknown>;
  reason?: string | null;
}

/** Writes an audit_logs row in the caller's tenant transaction (conventions §10). */
export async function writeAudit(tx: Tx, workspaceId: string, ctx: RequestContext, entry: AuditEntry): Promise<void> {
  const impersonationId = ctx.impersonation?.id ?? null;
  await tx.insert(auditLogs).values({
    workspaceId,
    actorType: impersonationId ? "platform_admin" : "user",
    actorUserId: ctx.user?.id ?? null,
    impersonationId,
    action: entry.action,
    targetType: entry.targetType,
    targetId: entry.targetId,
    reason: entry.reason ?? null,
    diff: entry.diff ?? null,
    ip: ctx.ip,
    userAgent: ctx.userAgent,
    requestId: ctx.requestId,
  });
}
