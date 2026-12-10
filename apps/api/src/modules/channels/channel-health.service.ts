import { Inject, Injectable } from "@nestjs/common";
import type { ChannelHealth } from "@ecom/contracts";
import { checkChannelHealth, instagramWebhookFields, pageWebhookFields, type MetaChannels } from "@ecom/channels";
import { and, channelConnections, eq, inArray, isNull, ne, type Tx } from "@ecom/db";
import { AppError, type KeyRing, type Logger } from "@ecom/shared";
import { APP_LOGGER, KEY_RING } from "../../config/config.module.js";
import { RealtimeService } from "../../realtime/realtime.service.js";
import { TenantContext } from "../../tenancy/tenant-context.js";
import { decryptPin, decryptToken, encryptToken, settingsOf, type ChannelRow, type ChannelSettings } from "./channel-records.js";
import { META_CHANNELS } from "./meta.provider.js";

/** Stored snapshots younger than this are returned as-is by GET /channels/:id/health. */
const FRESH_MS = 5 * 60_000;

/**
 * Runs the Meta health check for one connection and persists the result:
 * health snapshot, webhook_subscribed, token expiry, status (needs_reauth <-> active), refreshed IG tokens,
 * WhatsApp quality/tier and pending registration. Emits `channel.health_changed` through the outbox.
 * Exported by ChannelsModule so other modules (admin console, scheduler) can reuse it.
 */
@Injectable()
export class ChannelHealthService {
  constructor(
    private readonly tenant: TenantContext,
    private readonly realtime: RealtimeService,
    @Inject(META_CHANNELS) private readonly meta: MetaChannels,
    @Inject(KEY_RING) private readonly keys: KeyRing,
    @Inject(APP_LOGGER) private readonly log: Logger,
  ) {}

  /** Webhook fields a connection needs. Page fields are shared by the messenger + fb_comments rows of one Page. */
  async subscribeFieldsFor(tx: Tx, row: ChannelRow): Promise<string[]> {
    if (row.type === "instagram") return instagramWebhookFields(settingsOf(row).commentsEnabled !== false);
    if (row.type === "whatsapp") return ["messages"];
    const siblings = await tx
      .select({ type: channelConnections.type })
      .from(channelConnections)
      .where(
        and(
          eq(channelConnections.workspaceId, row.workspaceId),
          eq(channelConnections.externalId, row.externalId),
          inArray(channelConnections.type, ["messenger", "fb_comments"]),
          isNull(channelConnections.disconnectedAt),
          ne(channelConnections.id, row.id),
        ),
      );
    const types = new Set([row.type, ...siblings.map((s) => s.type)]);
    return pageWebhookFields({ messenger: types.has("messenger"), comments: types.has("fb_comments") });
  }

  /** Health for the current workspace's connection; re-checks when the snapshot is stale or `force`. */
  async get(channelId: string, opts: { force?: boolean; autoResubscribe?: boolean } = {}): Promise<ChannelHealth> {
    return this.check(this.tenant.workspaceId, channelId, opts);
  }

  async check(workspaceId: string, channelId: string, opts: { force?: boolean; autoResubscribe?: boolean } = {}): Promise<ChannelHealth> {
    const loaded = await this.tenant.runFor(workspaceId, async (tx) => {
      const [row] = await tx
        .select()
        .from(channelConnections)
        .where(and(eq(channelConnections.workspaceId, workspaceId), eq(channelConnections.id, channelId), isNull(channelConnections.disconnectedAt)))
        .limit(1);
      if (!row) return null;
      return { row, fields: await this.subscribeFieldsFor(tx, row) };
    });
    if (!loaded) throw AppError.notFound("Channel", channelId);
    const { row, fields } = loaded;

    const checkedAt = row.health?.checkedAt ? Date.parse(row.health.checkedAt) : 0;
    if (!opts.force && row.health && Date.now() - checkedAt < FRESH_MS) return row.health;

    let token: string | null = null;
    try {
      token = decryptToken(this.keys, row);
    } catch (err) {
      this.log.error({ err: (err as Error).message, channelId }, "channel token decrypt failed");
    }
    const settings = settingsOf(row);
    const outcome = await checkChannelHealth(this.meta.oauth, {
      type: row.type,
      externalId: row.externalId,
      externalParentId: row.externalParentId,
      accessToken: token,
      scopes: row.scopes,
      tokenExpiresAt: row.tokenExpiresAt,
      lastEventAt: row.lastEventAt,
      lastErrorAt: row.lastErrorAt,
      lastError: row.lastError,
      subscribeFields: fields,
      autoResubscribe: opts.autoResubscribe ?? true,
      ...(row.type === "whatsapp"
        ? {
            whatsapp: {
              coexistence: settings.coexistence === true,
              pendingRegistrationPin: settings.registered === false ? decryptPin(this.keys, row) : null,
            },
          }
        : {}),
    });

    const prevLevel = row.health?.level ?? null;
    let status = row.status;
    if (outcome.tokenValid === false) status = "needs_reauth";
    else if (outcome.tokenValid === true && (status === "needs_reauth" || status === "error")) status = "active";

    const nextSettings: ChannelSettings = { ...settings };
    if (outcome.whatsappPhone) {
      nextSettings.qualityRating = outcome.whatsappPhone.qualityRating;
      nextSettings.messagingTier = outcome.whatsappPhone.messagingTier;
      nextSettings.displayPhoneNumber = outcome.whatsappPhone.displayPhoneNumber ?? settings.displayPhoneNumber ?? null;
      nextSettings.verifiedName = outcome.whatsappPhone.verifiedName ?? settings.verifiedName ?? null;
    }
    if (outcome.registered) {
      nextSettings.registered = true;
      nextSettings.registrationError = null;
    }

    await this.tenant.runFor(workspaceId, async (tx) => {
      await tx
        .update(channelConnections)
        .set({
          health: outcome.health,
          status,
          webhookSubscribed: outcome.webhookSubscribed ?? row.webhookSubscribed,
          tokenExpiresAt: outcome.tokenExpiresAt,
          settings: nextSettings,
          ...(outcome.refreshedToken ? { encryptedToken: encryptToken(this.keys, row.workspaceId, row.id, outcome.refreshedToken.accessToken) } : {}),
          updatedAt: new Date(),
        })
        .where(and(eq(channelConnections.workspaceId, workspaceId), eq(channelConnections.id, row.id)));
      if (prevLevel !== outcome.health.level || status !== row.status) {
        await this.realtime.outbox(tx, workspaceId, [
          { to: "inbox", event: { type: "channel.health_changed", payload: { channelId: row.id, health: outcome.health } } },
        ]);
      }
    });

    if (outcome.resubscribed) this.log.info({ channelId: row.id, type: row.type }, "channel webhooks re-subscribed");
    return outcome.health;
  }
}
