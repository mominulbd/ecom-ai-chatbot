/**
 * Small helpers shared by the commerce modules (catalog, orders, delivery).
 * Pure helpers (cursor, LIKE escaping) plus transaction-bound writers for audit logs and outbox rows.
 */
import { RT_CHANNELS, type InboxEvent } from "@ecom/contracts";
import { auditLogs, outboxEvents, type Tx } from "@ecom/db";
import { AppError } from "@ecom/shared";
import type { TenantContext } from "../../tenancy/tenant-context.js";

/* --------------------------------- cursors --------------------------------- */

/** Opaque cursor: base64url(JSON). */
export function encodeCursor(value: Record<string, unknown>): string {
  return Buffer.from(JSON.stringify(value), "utf8").toString("base64url");
}

export function decodeCursor<T extends Record<string, unknown>>(cursor: string | undefined, guard: (v: Record<string, unknown>) => v is T): T | null {
  if (!cursor) return null;
  try {
    const parsed = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed) && guard(parsed as Record<string, unknown>)) return parsed as T;
  } catch {
    /* fall through */
  }
  throw AppError.validation({ cursor: ["invalid_cursor"] }, "Invalid cursor");
}

/** Escapes %, _ and \ for ILIKE patterns. */
export function escapeLike(input: string): string {
  return input.replace(/[\\%_]/g, (m) => `\\${m}`);
}

/** Postgres unique violation (23505), optionally on a given constraint/index. */
export function isUniqueViolation(err: unknown, constraint?: string): boolean {
  const e = (err as { cause?: unknown })?.cause ?? err;
  const code = (e as { code?: string })?.code;
  if (code !== "23505") return false;
  if (!constraint) return true;
  const name = (e as { constraint_name?: string; constraint?: string }).constraint_name ?? (e as { constraint?: string }).constraint;
  return name === constraint;
}

/* ---------------------------------- audit ---------------------------------- */

export interface AuditInput {
  action: string;
  targetType: string;
  targetId: string;
  diff?: Record<string, unknown>;
  reason?: string;
}

/** Writes an audit_logs row in the current tenant transaction (actor = signed-in user or impersonating admin). */
export async function writeAudit(tx: Tx, tenant: TenantContext, input: AuditInput): Promise<void> {
  const req = tenant.request;
  const impersonationId = tenant.impersonationId;
  await tx.insert(auditLogs).values({
    workspaceId: tenant.workspaceId,
    actorType: impersonationId ? "platform_admin" : "user",
    actorUserId: req.user?.id ?? null,
    impersonationId,
    action: input.action,
    targetType: input.targetType,
    targetId: input.targetId,
    reason: input.reason ?? null,
    diff: input.diff ?? null,
    ip: req.ip,
    userAgent: req.userAgent,
    requestId: req.requestId,
  });
}

/* --------------------------------- outbox ---------------------------------- */

type Distribute<E> = E extends { type: infer T; payload: infer P } ? { type: T; payload: P } : never;

/**
 * Queues an inbox-channel realtime event in the transactional outbox (relayed to Centrifugo by the worker "outbox"
 * role). The stored payload is the full event envelope `{ type, at, payload }` as clients receive it.
 */
export async function queueInboxEvent(tx: Tx, workspaceId: string, event: Distribute<InboxEvent>): Promise<void> {
  const envelope = { type: event.type, at: new Date().toISOString(), payload: event.payload };
  await tx.insert(outboxEvents).values({
    workspaceId,
    topic: "realtime",
    destination: RT_CHANNELS.inbox(workspaceId),
    eventType: event.type,
    payload: envelope as unknown as Record<string, unknown>,
  });
}

/** ISO string from a Date (or a driver string). */
export function iso(d: Date | string): string {
  return (d instanceof Date ? d : new Date(d)).toISOString();
}
