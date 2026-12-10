import { Inject, Injectable } from "@nestjs/common";
import { AuditLogEntry, type ActorType, type AuditLogPage, type AuditLogQuery } from "@ecom/contracts";
import { and, auditLogs, desc, eq, lt, users, withSystem, withWorkspace, type Database, type Executor } from "@ecom/db";
import { AppError, isUuid, type Logger } from "@ecom/shared";
import { APP_LOGGER } from "../../config/config.module.js";
import { DB } from "../../db/db.module.js";
import { currentRequestContext } from "../../common/request-context.js";
import { TenantContext } from "../../tenancy/tenant-context.js";

/** Who performed the action. Omit (pass `null`) to derive it from the current request. */
export interface AuditActor {
  type: ActorType;
  userId?: string | null;
}

export interface AuditTarget {
  /** Entity kind in snake_case: workspace, member, invitation, channel, order, product … */
  type: string;
  id?: string | null;
}

export interface AuditMeta {
  /** Before/after values. Secrets are redacted automatically. Use `auditDiff()` to build it. */
  diff?: Record<string, unknown> | null;
  reason?: string | null;
  /**
   * Workspace the entry belongs to. Defaults to the request's workspace.
   * `null` = platform-level entry (admin console), written with the RLS bypass.
   */
  workspaceId?: string | null;
  /**
   * Write inside the caller's transaction (recommended: same transaction as the change).
   * For tenant entries it must be a `TenantContext.run` / `withWorkspace` transaction of the same workspace
   * (or a `withSystem` transaction).
   */
  tx?: Executor;
  /** Overrides the impersonation id taken from the request context. */
  impersonationId?: string | null;
}

const ACTION_RE = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;
const SECRET_KEY_RE = /(token|secret|password|passwd|api[_-]?key|authorization|cookie|signature|private[_-]?key|otp)/i;
const MAX_DEPTH = 6;
const MAX_STRING = 2000;

/** Redacts secret-looking keys and truncates long strings, recursively. */
export function redactAuditValue(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value ?? null;
  if (typeof value === "string") return value.length > MAX_STRING ? `${value.slice(0, MAX_STRING)}…` : value;
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (typeof value === "bigint") return value.toString();
  if (value instanceof Date) return value.toISOString();
  if (depth >= MAX_DEPTH) return "[truncated]";
  if (Array.isArray(value)) return value.slice(0, 100).map((v) => redactAuditValue(v, depth + 1));
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SECRET_KEY_RE.test(k) ? "[redacted]" : redactAuditValue(v, depth + 1);
    }
    return out;
  }
  return String(value);
}

/**
 * Builds a `{ field: { from, to } }` diff for the keys that changed.
 *   auditDiff(before, after, ["name", "phone"]) -> { name: { from: "A", to: "B" } }
 */
export function auditDiff<T extends Record<string, unknown>>(before: Partial<T>, after: Partial<T>, keys: readonly (keyof T)[]): Record<string, { from: unknown; to: unknown }> {
  const diff: Record<string, { from: unknown; to: unknown }> = {};
  for (const key of keys) {
    const from = before[key] ?? null;
    const to = after[key] ?? null;
    if (JSON.stringify(from) !== JSON.stringify(to)) diff[String(key)] = { from, to };
  }
  return diff;
}

/**
 * Append-only audit log used by every feature module (global provider):
 *
 *   constructor(private readonly audit: AuditService) {}
 *   await this.tenant.run(async (tx) => {
 *     await tx.update(orders)...;
 *     await this.audit.record(null, "order.status_changed", { type: "order", id }, { tx, diff: { status: { from, to } } });
 *   });
 *
 * Actor, ip, user agent, request id and impersonation id come from the request context automatically.
 * Outside a request (workers) pass the actor explicitly, e.g. `{ type: "system" }` or `{ type: "ai" }`.
 */
@Injectable()
export class AuditService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(APP_LOGGER) private readonly log: Logger,
    private readonly tenant: TenantContext,
  ) {}

  async record(actor: AuditActor | null, action: string, target: AuditTarget | null, meta: AuditMeta = {}): Promise<void> {
    if (!ACTION_RE.test(action)) throw new Error(`audit: action must be dot.case, got "${action}"`);
    const ctx = currentRequestContext();

    const impersonationId = meta.impersonationId !== undefined ? meta.impersonationId : (ctx?.impersonation?.id ?? null);
    const resolvedActor: AuditActor = actor ?? (ctx?.user ? { type: impersonationId ? "platform_admin" : "user", userId: ctx.user.id } : { type: "system" });
    const workspaceId = meta.workspaceId !== undefined ? meta.workspaceId : (ctx?.workspace?.id ?? null);

    const row: typeof auditLogs.$inferInsert = {
      workspaceId,
      actorType: resolvedActor.type,
      actorUserId: resolvedActor.userId ?? null,
      impersonationId,
      action,
      targetType: target?.type ?? null,
      targetId: target?.id ?? null,
      reason: meta.reason ?? null,
      diff: meta.diff ? (redactAuditValue(meta.diff) as Record<string, unknown>) : null,
      ip: ctx?.ip ?? null,
      userAgent: ctx?.userAgent ? ctx.userAgent.slice(0, 512) : null,
      requestId: ctx?.requestId ?? null,
    };

    if (meta.tx) {
      await meta.tx.insert(auditLogs).values(row);
      return;
    }
    if (workspaceId) {
      await withWorkspace(this.db, workspaceId, (tx) => tx.insert(auditLogs).values(row));
    } else {
      await withSystem(this.db, (tx) => tx.insert(auditLogs).values(row));
    }
  }

  /** Like `record` but never throws (for best-effort entries outside the main transaction). */
  async recordSafe(actor: AuditActor | null, action: string, target: AuditTarget | null, meta: AuditMeta = {}): Promise<void> {
    try {
      await this.record(actor, action, target, meta);
    } catch (err) {
      this.log.error({ err, action }, "audit record failed");
    }
  }

  /** GET /audit-logs — newest first, keyset pagination on the (time-ordered UUIDv7) id. */
  async list(query: AuditLogQuery): Promise<AuditLogPage> {
    const ws = this.tenant.workspaceId;
    if (query.cursor !== undefined && !isUuid(query.cursor)) throw AppError.validation({ cursor: ["Invalid cursor"] });
    const limit = query.limit;

    const rows = await this.tenant.run((tx) =>
      tx
        .select({
          id: auditLogs.id,
          action: auditLogs.action,
          actorType: auditLogs.actorType,
          actorUserId: auditLogs.actorUserId,
          actorName: users.name,
          actorEmail: users.email,
          targetType: auditLogs.targetType,
          targetId: auditLogs.targetId,
          diff: auditLogs.diff,
          impersonationId: auditLogs.impersonationId,
          ip: auditLogs.ip,
          createdAt: auditLogs.createdAt,
        })
        .from(auditLogs)
        .leftJoin(users, eq(users.id, auditLogs.actorUserId))
        .where(
          and(
            eq(auditLogs.workspaceId, ws),
            query.action ? eq(auditLogs.action, query.action) : undefined,
            query.actorId ? eq(auditLogs.actorUserId, query.actorId) : undefined,
            query.cursor ? lt(auditLogs.id, query.cursor) : undefined,
          ),
        )
        .orderBy(desc(auditLogs.id))
        .limit(limit + 1),
    );

    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const items = pageRows.map((r) =>
      AuditLogEntry.parse({
        id: r.id,
        action: r.action,
        actorType: r.actorType,
        actor:
          r.actorUserId && r.actorName
            ? {
                id: r.actorUserId,
                name: r.actorName,
                // Support staff are shown by name only.
                email: r.actorType === "platform_admin" ? null : (r.actorEmail ?? null),
              }
            : null,
        targetType: r.targetType,
        targetId: r.targetId,
        diff: r.diff ?? null,
        impersonationId: r.impersonationId,
        ip: r.ip,
        createdAt: r.createdAt.toISOString(),
      }),
    );
    return { items, nextCursor: hasMore ? (pageRows.at(-1)?.id ?? null) : null };
  }
}
