import type { ChannelHealth, ChannelStatus, HealthLevel } from "@ecom/contracts";
import { auditLogs, type Tx } from "@ecom/db";
import { AppError } from "@ecom/shared";
import type { RequestContext } from "../../common/request-context.js";

/* -------------------------------------------------------------------------- */
/* Cursors (opaque to clients)                                                 */
/* -------------------------------------------------------------------------- */

/** Offset cursor for small, computed-sort lists (tenants, channel health). */
export function encodeOffsetCursor(offset: number): string {
  return Buffer.from(`o:${offset}`, "utf8").toString("base64url");
}

export function decodeOffsetCursor(cursor: string | undefined): number {
  if (!cursor) return 0;
  const raw = safeDecode(cursor);
  const m = /^o:(\d{1,9})$/.exec(raw ?? "");
  if (!m) throw AppError.badRequest("Invalid cursor");
  return Number(m[1]);
}

/** Keyset cursor on (timestamp desc, id desc) for append-heavy lists (audit, webhooks, failures). */
export interface KeysetCursor {
  at: Date;
  id: string;
}

export function encodeKeysetCursor(at: Date, id: string): string {
  return Buffer.from(`k:${at.toISOString()}|${id}`, "utf8").toString("base64url");
}

export function decodeKeysetCursor(cursor: string | undefined): KeysetCursor | null {
  if (!cursor) return null;
  const raw = safeDecode(cursor);
  const m = /^k:([^|]+)\|([0-9a-f-]{36})$/i.exec(raw ?? "");
  if (!m) throw AppError.badRequest("Invalid cursor");
  const at = new Date(m[1]!);
  if (Number.isNaN(at.getTime())) throw AppError.badRequest("Invalid cursor");
  return { at, id: m[2]! };
}

function safeDecode(cursor: string): string | null {
  try {
    return Buffer.from(cursor, "base64url").toString("utf8");
  } catch {
    return null;
  }
}

/* -------------------------------------------------------------------------- */
/* Value helpers                                                               */
/* -------------------------------------------------------------------------- */

/** Raw SQL aggregates come back as strings (int8/numeric) from postgres-js. */
export function toInt(v: unknown): number {
  if (v === null || v === undefined) return 0;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : 0;
}

export function toDate(v: unknown): Date | null {
  if (v === null || v === undefined) return null;
  const d = v instanceof Date ? v : new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d;
}

export function iso(v: unknown): string | null {
  return toDate(v)?.toISOString() ?? null;
}

/** Non-null ISO string (for NOT NULL columns). */
export function isoReq(v: unknown): string {
  return toDate(v)?.toISOString() ?? new Date(0).toISOString();
}

/** micro-USD -> USD, rounded to 6 decimals (no float drift in the JSON). */
export function microsToUsd(micros: unknown): number {
  return Math.round(toInt(micros)) / 1_000_000;
}

/** USD -> poisha at the configured rate. */
export function usdToBdtMinor(usd: number, rate: number): number {
  return Math.round(usd * rate * 100);
}

/* -------------------------------------------------------------------------- */
/* Channel health                                                              */
/* -------------------------------------------------------------------------- */

/** Level when no health snapshot was stored yet: derived from the connection status. */
export function levelFromStatus(status: ChannelStatus): HealthLevel {
  return status === "active" ? "healthy" : "broken";
}

/** SQL expression (alias `c`) mirroring channelHealthOf().level, for filters and aggregates. */
export const CHANNEL_LEVEL_SQL = `coalesce(c.health->>'level', case when c.status = 'active' then 'healthy' else 'broken' end)`;

/** Full ChannelHealth for a connection row (stored snapshot or a synthesized one). */
export function channelHealthOf(row: {
  status: ChannelStatus;
  health: ChannelHealth | null;
  lastEventAt: Date | null;
  lastError: string | null;
  lastErrorAt: Date | null;
}): ChannelHealth {
  if (row.health) {
    return {
      ...row.health,
      // Disconnected/reauth status always wins over a stale "healthy" snapshot.
      level: row.status === "active" ? row.health.level : "broken",
      lastEventAt: row.health.lastEventAt ?? iso(row.lastEventAt),
      lastErrorAt: row.health.lastErrorAt ?? iso(row.lastErrorAt),
      lastError: row.health.lastError ?? row.lastError,
    };
  }
  return {
    level: levelFromStatus(row.status),
    checks: [],
    lastEventAt: iso(row.lastEventAt),
    lastErrorAt: iso(row.lastErrorAt),
    lastError: row.lastError,
    whatsapp: null,
    checkedAt: null,
  };
}

/* -------------------------------------------------------------------------- */
/* Audit                                                                       */
/* -------------------------------------------------------------------------- */

export interface AdminAuditInput {
  /** Tenant the action concerns (tenant-visible) or null for platform-level actions. */
  workspaceId: string | null;
  action: string;
  targetType?: string | null;
  targetId?: string | null;
  reason?: string | null;
  diff?: Record<string, unknown> | null;
  impersonationId?: string | null;
}

/**
 * Appends an audit_logs row for an admin-console action, inside the caller's (system) transaction.
 * Every admin read of tenant detail and every admin write goes through here.
 */
export async function writeAdminAudit(tx: Tx, ctx: RequestContext, input: AdminAuditInput): Promise<void> {
  await tx.insert(auditLogs).values({
    workspaceId: input.workspaceId,
    actorType: "platform_admin",
    actorUserId: ctx.user?.id ?? null,
    impersonationId: input.impersonationId ?? null,
    action: input.action,
    targetType: input.targetType ?? null,
    targetId: input.targetId ?? null,
    reason: input.reason ?? null,
    diff: input.diff ?? null,
    ip: ctx.ip,
    userAgent: ctx.userAgent,
    requestId: ctx.requestId,
  });
}

/** Dhaka (UTC+6, no DST) midnight of a YYYY-MM-DD date as a UTC instant. */
export function dhakaDayStart(date: string): Date {
  return new Date(`${date}T00:00:00+06:00`);
}

/** Adds days to a YYYY-MM-DD date string. */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Inclusive list of YYYY-MM-DD dates. */
export function dateRange(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to && out.length < 400; d = addDays(d, 1)) out.push(d);
  return out;
}

/** Escapes LIKE wildcards in user search input. */
export function likePattern(q: string): string {
  return `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}
