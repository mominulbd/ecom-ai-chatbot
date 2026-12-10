import { Inject, Injectable } from "@nestjs/common";
import type { ChannelConnection, ChannelsResponse, UpdateChannelBody } from "@ecom/contracts";
import { pageWebhookFields, type MetaChannels } from "@ecom/channels";
import { and, asc, channelConnections, count, eq, inArray, isNull, ne, users } from "@ecom/db";
import { AppError, type KeyRing, type Logger } from "@ecom/shared";
import { APP_LOGGER, KEY_RING } from "../../config/config.module.js";
import { RealtimeService } from "../../realtime/realtime.service.js";
import { TenantContext } from "../../tenancy/tenant-context.js";
import { decryptToken, emptySettingsSecrets, healthOf, settingsOf, toChannelDto, writeChannelAudit, type ChannelRow } from "./channel-records.js";
import { META_CHANNELS } from "./meta.provider.js";

@Injectable()
export class ChannelsService {
  constructor(
    private readonly tenant: TenantContext,
    private readonly realtime: RealtimeService,
    @Inject(META_CHANNELS) private readonly meta: MetaChannels,
    @Inject(KEY_RING) private readonly keys: KeyRing,
    @Inject(APP_LOGGER) private readonly log: Logger,
  ) {}

  async list(): Promise<ChannelsResponse> {
    const ws = this.tenant.workspaceId;
    const rows = await this.tenant.run((tx) =>
      tx
        .select({ c: channelConnections, byId: users.id, byName: users.name })
        .from(channelConnections)
        .leftJoin(users, eq(users.id, channelConnections.connectedBy))
        .where(and(eq(channelConnections.workspaceId, ws), isNull(channelConnections.disconnectedAt)))
        .orderBy(asc(channelConnections.type), asc(channelConnections.connectedAt)),
    );
    return { items: rows.map((r) => toChannelDto(r.c, r.byId && r.byName ? { id: r.byId, name: r.byName } : null)) };
  }

  /** DTOs for specific connection ids of the current workspace (after connect flows). */
  async getMany(ids: string[]): Promise<ChannelConnection[]> {
    if (ids.length === 0) return [];
    const ws = this.tenant.workspaceId;
    const rows = await this.tenant.run((tx) =>
      tx
        .select({ c: channelConnections, byId: users.id, byName: users.name })
        .from(channelConnections)
        .leftJoin(users, eq(users.id, channelConnections.connectedBy))
        .where(and(eq(channelConnections.workspaceId, ws), inArray(channelConnections.id, ids))),
    );
    return rows.map((r) => toChannelDto(r.c, r.byId && r.byName ? { id: r.byId, name: r.byName } : null));
  }

  private async loadLive(channelId: string): Promise<ChannelRow> {
    const ws = this.tenant.workspaceId;
    const [row] = await this.tenant.run((tx) =>
      tx
        .select()
        .from(channelConnections)
        .where(and(eq(channelConnections.workspaceId, ws), eq(channelConnections.id, channelId), isNull(channelConnections.disconnectedAt)))
        .limit(1),
    );
    if (!row) throw AppError.notFound("Channel", channelId);
    return row;
  }

  async update(channelId: string, body: UpdateChannelBody): Promise<ChannelConnection> {
    const ws = this.tenant.workspaceId;
    const ctx = this.tenant.request;
    const before = await this.loadLive(channelId);
    const patch: Partial<typeof channelConnections.$inferInsert> = {};
    const diff: Record<string, unknown> = {};
    if (body.aiEnabled !== undefined && body.aiEnabled !== before.aiEnabled) {
      patch.aiEnabled = body.aiEnabled;
      diff["aiEnabled"] = { from: before.aiEnabled, to: body.aiEnabled };
    }
    if (body.name !== undefined && body.name !== before.name) {
      patch.name = body.name;
      diff["name"] = { from: before.name, to: body.name };
    }
    if (Object.keys(patch).length > 0) {
      await this.tenant.run(async (tx) => {
        await tx
          .update(channelConnections)
          .set({ ...patch, updatedAt: new Date() })
          .where(and(eq(channelConnections.workspaceId, ws), eq(channelConnections.id, channelId)));
        await writeChannelAudit(tx, ctx, ws, "channel.updated", channelId, diff);
      });
    }
    const [dto] = await this.getMany([channelId]);
    if (!dto) throw AppError.notFound("Channel", channelId);
    return dto;
  }

  /**
   * Disconnects a channel: wipes the token and secrets, marks it disconnected (the row stays for history:
   * conversations/messages keep their FK), then best-effort removes the Meta webhook subscription.
   */
  async disconnect(channelId: string): Promise<{ ok: true }> {
    const ws = this.tenant.workspaceId;
    const ctx = this.tenant.request;
    const row = await this.loadLive(channelId);
    let token: string | null = null;
    try {
      token = decryptToken(this.keys, row);
    } catch {
      token = null;
    }

    const { siblingTypes } = await this.tenant.run(async (tx) => {
      const now = new Date();
      await tx
        .update(channelConnections)
        .set({
          status: "disconnected",
          disconnectedAt: now,
          encryptedToken: null,
          webhookSubscribed: false,
          settings: emptySettingsSecrets(settingsOf(row)),
          health: { ...healthOf(row), level: "broken", checkedAt: now.toISOString() },
          updatedAt: now,
        })
        .where(and(eq(channelConnections.workspaceId, ws), eq(channelConnections.id, channelId)));
      await writeChannelAudit(tx, ctx, ws, "channel.disconnected", channelId, { type: row.type, externalId: row.externalId, name: row.name });
      const siblings =
        row.type === "messenger" || row.type === "fb_comments"
          ? await tx
              .select({ type: channelConnections.type })
              .from(channelConnections)
              .where(
                and(
                  eq(channelConnections.workspaceId, ws),
                  eq(channelConnections.externalId, row.externalId),
                  inArray(channelConnections.type, ["messenger", "fb_comments"]),
                  isNull(channelConnections.disconnectedAt),
                  ne(channelConnections.id, row.id),
                ),
              )
          : [];
      return { siblingTypes: new Set(siblings.map((s) => s.type)) };
    });

    if (token) void this.cleanupRemote(row, token, siblingTypes);
    return { ok: true };
  }

  private async cleanupRemote(row: ChannelRow, token: string, siblingTypes: Set<string>): Promise<void> {
    try {
      if (row.type === "messenger" || row.type === "fb_comments") {
        const fields = pageWebhookFields({ messenger: siblingTypes.has("messenger"), comments: siblingTypes.has("fb_comments") });
        if (fields.length > 0) await this.meta.oauth.subscribePage(row.externalId, token, fields);
        else await this.meta.oauth.unsubscribePage(row.externalId, token);
      } else if (row.type === "instagram") {
        await this.meta.oauth.unsubscribeInstagram(row.externalId, token);
      } else if (row.type === "whatsapp" && row.externalParentId) {
        // Another live number of the same WABA (any workspace) still needs the WABA subscription.
        const [others] = await this.tenant.system((tx) =>
          tx
            .select({ n: count() })
            .from(channelConnections)
            .where(and(eq(channelConnections.type, "whatsapp"), eq(channelConnections.externalParentId, row.externalParentId as string), isNull(channelConnections.disconnectedAt))),
        );
        if ((others?.n ?? 0) === 0) await this.meta.oauth.unsubscribeWaba(row.externalParentId, token);
      }
    } catch (err) {
      this.log.warn({ channelId: row.id, type: row.type, err: (err as Error).message }, "channel webhook cleanup failed (ignored)");
    }
  }
}
