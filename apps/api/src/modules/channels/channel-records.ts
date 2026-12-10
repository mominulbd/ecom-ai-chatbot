import type { ChannelConnection, ChannelHealth, ChannelStatus } from "@ecom/contracts";
import { auditLogs, channelConnections, type Tx } from "@ecom/db";
import { emptyHealth } from "@ecom/channels";
import { channelTokenAad, decryptSecret, encryptSecret, type KeyRing } from "@ecom/shared";
import type { RequestContext } from "../../common/request-context.js";

export type ChannelRow = typeof channelConnections.$inferSelect;

/** Shape of channel_connections.settings written by this module (all optional). */
export interface ChannelSettings {
  /** Facebook user (app-scoped id) who connected the Page / WABA: used by data-deletion & deauthorize callbacks. */
  metaUserId?: string;
  pageTasks?: string[];
  category?: string | null;
  /** Instagram */
  commentsEnabled?: boolean;
  accountType?: string | null;
  appScopedId?: string | null;
  /** WhatsApp */
  coexistence?: boolean;
  wabaId?: string;
  wabaName?: string | null;
  businessId?: string | null;
  displayPhoneNumber?: string | null;
  verifiedName?: string | null;
  qualityRating?: string;
  messagingTier?: string | null;
  registered?: boolean;
  /** Encrypted 6-digit two-step verification PIN (AAD purpose "wa_pin"). */
  encryptedPin?: string;
  registrationError?: string | null;
  contactsSyncRequestId?: string | null;
  historySyncRequestId?: string | null;
  coexistenceSyncError?: string | null;
  [key: string]: unknown;
}

export function settingsOf(row: Pick<ChannelRow, "settings">): ChannelSettings {
  return (row.settings ?? {}) as ChannelSettings;
}

export function encryptToken(keys: KeyRing, workspaceId: string, channelId: string, token: string): string {
  return encryptSecret(keys, token, channelTokenAad(workspaceId, channelId));
}

export function decryptToken(keys: KeyRing, row: Pick<ChannelRow, "workspaceId" | "id" | "encryptedToken">): string | null {
  if (!row.encryptedToken) return null;
  return decryptSecret(keys, row.encryptedToken, channelTokenAad(row.workspaceId, row.id));
}

export function encryptPin(keys: KeyRing, workspaceId: string, channelId: string, pin: string): string {
  return encryptSecret(keys, pin, channelTokenAad(workspaceId, channelId, "wa_pin"));
}

export function decryptPin(keys: KeyRing, row: Pick<ChannelRow, "workspaceId" | "id" | "settings">): string | null {
  const sealed = settingsOf(row).encryptedPin;
  if (!sealed) return null;
  try {
    return decryptSecret(keys, sealed, channelTokenAad(row.workspaceId, row.id, "wa_pin"));
  } catch {
    return null;
  }
}

/** Health shown when no check has run yet (or the stored snapshot is missing). */
export function healthOf(row: Pick<ChannelRow, "health" | "status" | "lastEventAt" | "lastErrorAt" | "lastError">): ChannelHealth {
  if (row.health) return row.health;
  const level = row.status === "needs_reauth" || row.status === "error" ? "broken" : "healthy";
  return {
    ...emptyHealth(level),
    lastEventAt: row.lastEventAt?.toISOString() ?? null,
    lastErrorAt: row.lastErrorAt?.toISOString() ?? null,
    lastError: row.lastError,
  };
}

export function toChannelDto(row: ChannelRow, connectedBy: { id: string; name: string } | null): ChannelConnection {
  return {
    id: row.id,
    type: row.type,
    status: row.status as ChannelStatus,
    name: row.name,
    externalId: row.externalId,
    username: row.username,
    pictureUrl: row.pictureUrl,
    aiEnabled: row.aiEnabled,
    health: healthOf(row),
    connectedAt: row.connectedAt.toISOString(),
    connectedBy,
  };
}

/** Inserts an audit_logs row in the caller's tenant transaction (CONVENTIONS §10). */
export async function writeChannelAudit(
  tx: Tx,
  ctx: RequestContext,
  workspaceId: string,
  action: string,
  channelId: string,
  diff: Record<string, unknown> | null,
  reason: string | null = null,
): Promise<void> {
  await tx.insert(auditLogs).values({
    workspaceId,
    actorType: ctx.impersonation ? "platform_admin" : "user",
    actorUserId: ctx.user?.id ?? null,
    impersonationId: ctx.impersonation?.id ?? null,
    action,
    targetType: "channel_connection",
    targetId: channelId,
    reason,
    diff,
    ip: ctx.ip,
    userAgent: ctx.userAgent,
    requestId: ctx.requestId,
  });
}

/** Removes stored secrets from settings (disconnect / data deletion). */
export function emptySettingsSecrets(settings: ChannelSettings): ChannelSettings {
  const { encryptedPin: _pin, ...rest } = settings;
  return rest;
}
