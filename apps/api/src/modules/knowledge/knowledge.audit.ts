import { auditLogs, type Tx } from "@ecom/db";
import type { TenantContext } from "../../tenancy/tenant-context.js";

export interface AuditEntry {
  action: string;
  targetType: string;
  targetId: string;
  diff?: Record<string, unknown>;
}

/** Writes an audit_logs row in the caller's tenant transaction (actor = current user or impersonating admin). */
export async function writeAudit(tx: Tx, tenant: TenantContext, entry: AuditEntry): Promise<void> {
  const req = tenant.request;
  const impersonationId = tenant.impersonationId;
  await tx.insert(auditLogs).values({
    workspaceId: tenant.workspaceId,
    actorType: impersonationId ? "platform_admin" : "user",
    actorUserId: req.user?.id ?? null,
    impersonationId,
    action: entry.action,
    targetType: entry.targetType,
    targetId: entry.targetId,
    diff: entry.diff ?? null,
    ip: req.ip,
    userAgent: req.userAgent,
    requestId: req.requestId,
  });
}

/** Clips long free text so audit diffs stay small (knowledge answers can be 4,000 chars). */
export function clip(value: string | null | undefined, max = 200): string | null {
  if (value === null || value === undefined) return null;
  return value.length > max ? `${value.slice(0, max)}…` : value;
}
