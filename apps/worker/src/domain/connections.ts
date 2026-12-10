import type { ChannelType } from "@ecom/contracts";
import { and, channelConnections, eq, isNull, ne, withSystem, workspaces, type Database, type Tx } from "@ecom/db";
import { channelTokenAad, decryptSecret, type KeyRing } from "@ecom/shared";
import type { ChannelConn } from "../ports/channels.js";

export type ConnectionRow = typeof channelConnections.$inferSelect;

export class ChannelUnavailableError extends Error {
  constructor(
    readonly reason: "missing" | "disconnected" | "no_token" | "needs_reauth",
    message: string,
  ) {
    super(message);
    this.name = "ChannelUnavailableError";
  }
}

/** Decrypts a connection's token into an adapter handle. */
export function toChannelConn(row: ConnectionRow, keyRing: KeyRing): ChannelConn {
  if (row.disconnectedAt) throw new ChannelUnavailableError("disconnected", `channel ${row.id} is disconnected`);
  if (!row.encryptedToken) throw new ChannelUnavailableError("no_token", `channel ${row.id} has no token`);
  const accessToken = decryptSecret(keyRing, row.encryptedToken, channelTokenAad(row.workspaceId, row.id));
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    type: row.type,
    externalId: row.externalId,
    externalParentId: row.externalParentId,
    settings: row.settings ?? {},
    accessToken,
  };
}

export async function loadConnection(tx: Tx, workspaceId: string, connectionId: string): Promise<ConnectionRow | null> {
  const rows = await tx
    .select()
    .from(channelConnections)
    .where(and(eq(channelConnections.workspaceId, workspaceId), eq(channelConnections.id, connectionId)))
    .limit(1);
  return rows[0] ?? null;
}

export interface ResolvedAccount {
  id: string;
  workspaceId: string;
  type: ChannelType;
}

const CACHE_TTL_MS = 60_000;

/**
 * Resolves (channel type, external account id) -> live connection across tenants. This is the one cross-tenant read
 * of ingest normalization (CONVENTIONS §4.5), so it runs under withSystem. Small in-process cache.
 */
export class AccountResolver {
  private readonly cache = new Map<string, { at: number; value: ResolvedAccount | null }>();

  constructor(private readonly db: Database) {}

  async resolve(types: ChannelType[], externalId: string): Promise<ResolvedAccount | null> {
    const key = `${types.join(",")}|${externalId}`;
    const hit = this.cache.get(key);
    if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value;
    const value = await withSystem(this.db, async (tx) => {
      const rows = await tx
        .select({ id: channelConnections.id, workspaceId: channelConnections.workspaceId, type: channelConnections.type })
        .from(channelConnections)
        // Soft-deleted workspaces (and their disconnected channels) never receive inbound events.
        .innerJoin(workspaces, eq(workspaces.id, channelConnections.workspaceId))
        .where(
          and(
            eq(channelConnections.externalId, externalId),
            isNull(channelConnections.disconnectedAt),
            ne(channelConnections.status, "disconnected"),
            isNull(workspaces.deletedAt),
          ),
        );
      return rows.find((r) => types.includes(r.type)) ?? null;
    });
    this.cache.set(key, { at: Date.now(), value });
    if (this.cache.size > 5_000) {
      const oldest = this.cache.keys().next().value;
      if (oldest !== undefined) this.cache.delete(oldest);
    }
    return value;
  }
}
