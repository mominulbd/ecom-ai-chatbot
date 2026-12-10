import { Inject, Injectable } from "@nestjs/common";
import type {
  AdminChannelHealthItem,
  AdminChannelHealthPage,
  AdminChannelHealthQuery,
  ChannelHealth,
  DeliveryFailure,
  DeliveryFailurePage,
  DeliveryFailureQuery,
  ReplayWebhooksBody,
  ReplayWebhooksResponse,
  WebhookFailurePage,
  WebhookFailureQuery,
} from "@ecom/contracts";
import {
  and,
  channelConnections,
  desc,
  eq,
  inArray,
  isNull,
  lt,
  messages,
  ne,
  or,
  sql,
  webhookEvents,
  workspaces,
  type Tx,
} from "@ecom/db";
import { alias } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { AppError, channelTokenAad, decryptSecret, type ApiEnv, type KeyRing, type Logger } from "@ecom/shared";
import { API_ENV, APP_LOGGER, KEY_RING } from "../../config/config.module.js";
import type { RequestContext } from "../../common/request-context.js";
import { QueueService } from "../../queue/queue.module.js";
import { RealtimeService } from "../../realtime/realtime.service.js";
import { TenantContext } from "../../tenancy/tenant-context.js";
import type { DeliveryRetryBody, DeliveryRetryResponse } from "@ecom/contracts";
import {
  CHANNEL_LEVEL_SQL,
  channelHealthOf,
  decodeKeysetCursor,
  decodeOffsetCursor,
  encodeKeysetCursor,
  encodeOffsetCursor,
  writeAdminAudit,
} from "./admin.util.js";
import { explainMetaError } from "./meta-errors.js";
import { MetaGraphError, subscribeAppWebhooks } from "./meta-subscribe.js";

/** channel_connections aliased as `c` so CHANNEL_LEVEL_SQL can be reused in where/order clauses. */
const cc = alias(channelConnections, "c");
const LEVEL_RANK = sql.raw(`case ${CHANNEL_LEVEL_SQL} when 'broken' then 0 when 'at_risk' then 1 else 2 end`);

/** Channel health, webhook dead letters and outbound delivery failures across all tenants. */
@Injectable()
export class AdminOpsService {
  constructor(
    private readonly tenant: TenantContext,
    private readonly queues: QueueService,
    private readonly realtime: RealtimeService,
    @Inject(API_ENV) private readonly env: ApiEnv,
    @Inject(KEY_RING) private readonly keys: KeyRing,
    @Inject(APP_LOGGER) private readonly log: Logger,
  ) {}

  /* ------------------------------ channel health ------------------------------ */

  async channelHealth(q: AdminChannelHealthQuery): Promise<AdminChannelHealthPage> {
    const offset = decodeOffsetCursor(q.cursor);
    const conds: SQL[] = [isNull(cc.disconnectedAt)];
    if (q.type) conds.push(eq(cc.type, q.type));
    if (q.workspaceId) conds.push(eq(cc.workspaceId, q.workspaceId));
    if (q.level) conds.push(sql`${sql.raw(CHANNEL_LEVEL_SQL)} = ${q.level}`);

    const rows = await this.tenant.system((tx) =>
      this.channelSelect(tx)
        .where(and(...conds))
        .orderBy(LEVEL_RANK, sql`${cc.lastErrorAt} desc nulls last`, desc(cc.connectedAt), desc(cc.id))
        .limit(q.limit + 1)
        .offset(offset),
    );
    return {
      items: rows.slice(0, q.limit).map((r) => this.toChannelItem(r)),
      nextCursor: rows.length > q.limit ? encodeOffsetCursor(offset + q.limit) : null,
    };
  }

  private channelSelect(tx: Tx) {
    const c = cc;
    return tx
      .select({
        id: c.id,
        workspaceId: c.workspaceId,
        workspaceName: workspaces.name,
        type: c.type,
        status: c.status,
        name: c.name,
        externalId: c.externalId,
        externalParentId: c.externalParentId,
        encryptedToken: c.encryptedToken,
        health: c.health,
        lastEventAt: c.lastEventAt,
        lastError: c.lastError,
        lastErrorAt: c.lastErrorAt,
        connectedAt: c.connectedAt,
      })
      .from(c)
      .innerJoin(workspaces, eq(workspaces.id, c.workspaceId))
      .$dynamic();
  }

  private toChannelItem(r: {
    id: string;
    workspaceId: string;
    workspaceName: string;
    type: AdminChannelHealthItem["type"];
    status: AdminChannelHealthItem["status"];
    name: string;
    externalId: string;
    health: ChannelHealth | null;
    lastEventAt: Date | null;
    lastError: string | null;
    lastErrorAt: Date | null;
    connectedAt: Date;
  }): AdminChannelHealthItem {
    return {
      id: r.id,
      workspaceId: r.workspaceId,
      workspaceName: r.workspaceName,
      type: r.type,
      status: r.status,
      name: r.name,
      externalId: r.externalId,
      health: channelHealthOf(r),
      connectedAt: r.connectedAt.toISOString(),
    };
  }

  /** Force webhook resubscribe for one connection (Graph `subscribed_apps`). Audited, tenant-visible. */
  async resubscribe(channelId: string, ctx: RequestContext): Promise<AdminChannelHealthItem> {
    const [row] = await this.tenant.system((tx) => this.channelSelect(tx).where(eq(cc.id, channelId)).limit(1));
    if (!row) throw AppError.notFound("Channel", channelId);
    if (row.status === "disconnected") throw AppError.conflict("Channel is disconnected; the tenant must reconnect it");
    if (!row.encryptedToken) throw new AppError("CHANNEL_NEEDS_REAUTH", "Channel has no stored token; the tenant must reconnect it");

    let token: string;
    try {
      token = decryptSecret(this.keys, row.encryptedToken, channelTokenAad(row.workspaceId, row.id));
    } catch (err) {
      this.log.error({ channelId, err: (err as Error).message }, "channel token decrypt failed");
      throw new AppError("CHANNEL_NEEDS_REAUTH", "Stored channel token could not be decrypted; the tenant must reconnect it");
    }

    const now = new Date();
    let failure: MetaGraphError | null = null;
    try {
      await subscribeAppWebhooks(this.env, { type: row.type, externalId: row.externalId, externalParentId: row.externalParentId, accessToken: token });
    } catch (err) {
      failure = err instanceof MetaGraphError ? err : new MetaGraphError((err as Error).message, null, null, 0);
    }

    const health = this.nextHealth(channelHealthOf(row), now, failure);
    await this.tenant.system(async (tx) => {
      await tx
        .update(channelConnections)
        .set(
          failure
            ? {
                health,
                lastError: failure.message.slice(0, 500),
                lastErrorAt: now,
                ...(failure.isAuthError ? { status: "needs_reauth" as const } : {}),
              }
            : { health, webhookSubscribed: true },
        )
        .where(eq(channelConnections.id, channelId));
      await writeAdminAudit(tx, ctx, {
        workspaceId: row.workspaceId,
        action: failure ? "admin.channel_resubscribe_failed" : "admin.channel_resubscribed",
        targetType: "channel_connection",
        targetId: channelId,
        diff: failure ? { error: failure.message.slice(0, 300), code: failure.code, subcode: failure.subcode } : { webhookSubscribed: true },
      });
    });
    await this.realtime.publishAdmin({ type: "channel.health_changed", payload: { workspaceId: row.workspaceId, channelId, health } });

    if (failure) {
      throw new AppError(failure.isAuthError ? "CHANNEL_NEEDS_REAUTH" : "CHANNEL_API_ERROR", `Resubscribe failed: ${failure.message}`, {
        details: { code: failure.code, subcode: failure.subcode },
      });
    }
    const [updated] = await this.tenant.system((tx) => this.channelSelect(tx).where(eq(cc.id, channelId)).limit(1));
    if (!updated) throw AppError.notFound("Channel", channelId);
    return this.toChannelItem(updated);
  }

  /** Updates the webhook_subscribed check and recomputes the level from the checks. */
  private nextHealth(prev: ChannelHealth, now: Date, failure: MetaGraphError | null): ChannelHealth {
    const at = now.toISOString();
    const check = {
      key: "webhook_subscribed" as const,
      status: failure ? ("fail" as const) : ("ok" as const),
      messageKey: failure ? (failure.isAuthError ? "channels.health.token_expired" : "channels.health.webhook_unsubscribed") : null,
      detail: failure ? failure.message.slice(0, 300) : null,
      checkedAt: at,
    };
    const checks = [...prev.checks.filter((c) => c.key !== "webhook_subscribed"), check];
    const level = checks.some((c) => c.status === "fail") ? "broken" : checks.some((c) => c.status === "warn") ? "at_risk" : "healthy";
    return {
      ...prev,
      level: failure?.isAuthError ? "broken" : level,
      checks,
      checkedAt: at,
      ...(failure ? { lastError: failure.message.slice(0, 500), lastErrorAt: at } : {}),
    };
  }

  /* ----------------------------- webhook failures ----------------------------- */

  async webhookFailures(q: WebhookFailureQuery): Promise<WebhookFailurePage> {
    const cursor = decodeKeysetCursor(q.cursor);
    const w = webhookEvents;
    const conds: (SQL | undefined)[] = [q.status ? eq(w.status, q.status) : inArray(w.status, ["failed", "ignored"])];
    if (q.provider) conds.push(eq(w.provider, q.provider));
    if (q.workspaceId) conds.push(eq(w.workspaceId, q.workspaceId));
    if (cursor) conds.push(or(lt(w.receivedAt, cursor.at), and(eq(w.receivedAt, cursor.at), lt(w.id, cursor.id))));

    const rows = await this.tenant.system((tx) =>
      tx
        .select({
          id: w.id,
          provider: w.provider,
          object: w.object,
          workspaceId: w.workspaceId,
          workspaceName: workspaces.name,
          status: w.status,
          attempts: w.attempts,
          error: w.error,
          receivedAt: w.receivedAt,
          lastAttemptAt: w.lastAttemptAt,
        })
        .from(w)
        .leftJoin(workspaces, eq(workspaces.id, w.workspaceId))
        .where(and(...conds))
        .orderBy(desc(w.receivedAt), desc(w.id))
        .limit(q.limit + 1),
    );
    const page = rows.slice(0, q.limit);
    const last = page[page.length - 1];
    return {
      items: page.map((r) => ({
        id: r.id,
        provider: r.provider,
        object: r.object,
        workspaceId: r.workspaceId,
        workspaceName: r.workspaceName ?? null,
        status: r.status === "ignored" ? "ignored" : "failed",
        attempts: r.attempts,
        error: r.error,
        receivedAt: r.receivedAt.toISOString(),
        lastAttemptAt: r.lastAttemptAt?.toISOString() ?? null,
      })),
      nextCursor: rows.length > q.limit && last ? encodeKeysetCursor(last.receivedAt, last.id) : null,
    };
  }

  /** Re-queues failed/ignored raw events to inbound.event (normalizer is idempotent on external ids). */
  async replayWebhooks(body: ReplayWebhooksBody, ctx: RequestContext): Promise<ReplayWebhooksResponse> {
    const ids = [...new Set(body.ids)];
    const claimed = await this.tenant.system(async (tx) => {
      const rows = await tx
        .update(webhookEvents)
        .set({ status: "received", error: null })
        .where(and(inArray(webhookEvents.id, ids), inArray(webhookEvents.status, ["failed", "ignored"])))
        .returning({ id: webhookEvents.id, provider: webhookEvents.provider, receivedAt: webhookEvents.receivedAt, workspaceId: webhookEvents.workspaceId });
      await writeAdminAudit(tx, ctx, {
        workspaceId: null,
        action: "admin.webhooks_replayed",
        targetType: "webhook_event",
        targetId: rows.length === 1 ? (rows[0]?.id ?? null) : null,
        diff: { requested: ids.length, replayed: rows.length, ids: rows.slice(0, 50).map((r) => r.id) },
      });
      return rows;
    });

    const stamp = Date.now();
    let enqueued = 0;
    for (const r of claimed) {
      try {
        await this.queues.add(
          "inbound.event",
          { webhookEventId: r.id, provider: r.provider, receivedAt: r.receivedAt.toISOString(), replay: true },
          { jobId: `replay-${r.id}-${stamp}` },
        );
        enqueued++;
      } catch (err) {
        this.log.error({ webhookEventId: r.id, err: (err as Error).message }, "webhook replay enqueue failed");
        // Put it back in the dead-letter list so it can be replayed again.
        await this.tenant
          .system((tx) =>
            tx
              .update(webhookEvents)
              .set({ status: "failed", error: `replay enqueue failed: ${(err as Error).message}`.slice(0, 500) })
              .where(eq(webhookEvents.id, r.id)),
          )
          .catch(() => undefined);
      }
    }
    return { enqueued };
  }

  /* ----------------------------- delivery failures ---------------------------- */

  async deliveryFailures(q: DeliveryFailureQuery): Promise<DeliveryFailurePage> {
    const cursor = decodeKeysetCursor(q.cursor);
    const m = messages;
    const conds: (SQL | undefined)[] = [
      inArray(m.deliveryStatus, ["failed", "unknown"]),
      eq(m.direction, "outbound"),
      ne(m.senderType, "customer"),
    ];
    if (q.workspaceId) conds.push(eq(m.workspaceId, q.workspaceId));
    if (q.errorCode) conds.push(eq(m.errorCode, q.errorCode));
    if (q.channel) conds.push(eq(channelConnections.type, q.channel));
    if (cursor) conds.push(or(lt(m.createdAt, cursor.at), and(eq(m.createdAt, cursor.at), lt(m.id, cursor.id))));

    const rows = await this.tenant.system((tx) =>
      tx
        .select({
          messageId: m.id,
          workspaceId: m.workspaceId,
          workspaceName: workspaces.name,
          channel: channelConnections.type,
          channelConnectionId: m.channelConnectionId,
          status: m.deliveryStatus,
          errorCode: m.errorCode,
          errorMessage: m.errorMessage,
          senderType: m.senderType,
          createdAt: m.createdAt,
        })
        .from(m)
        .innerJoin(workspaces, eq(workspaces.id, m.workspaceId))
        .innerJoin(channelConnections, eq(channelConnections.id, m.channelConnectionId))
        .where(and(...conds))
        .orderBy(desc(m.createdAt), desc(m.id))
        .limit(q.limit + 1),
    );
    const page = rows.slice(0, q.limit);
    const last = page[page.length - 1];
    return {
      items: page.map(
        (r): DeliveryFailure => ({
          messageId: r.messageId,
          workspaceId: r.workspaceId,
          workspaceName: r.workspaceName,
          channel: r.channel,
          channelConnectionId: r.channelConnectionId,
          status: r.status === "unknown" ? "unknown" : "failed",
          errorCode: r.errorCode,
          errorMessage: r.errorMessage,
          explanation: explainMetaError(r.channel, r.errorCode),
          senderType: r.senderType === "customer" ? "system" : r.senderType,
          createdAt: r.createdAt.toISOString(),
        }),
      ),
      nextCursor: rows.length > q.limit && last ? encodeKeysetCursor(last.createdAt, last.messageId) : null,
    };
  }

  /**
   * Re-sends one failed outbound message: compare-and-set failed -> queued, then enqueue outbound.send
   * (agent lane). The worker re-checks the 24h window and channel state before sending.
   */
  async retryDelivery(messageId: string, body: DeliveryRetryBody, ctx: RequestContext): Promise<DeliveryRetryResponse> {
    const msg = await this.tenant.system(async (tx) => {
      const [row] = await tx
        .select({
          id: messages.id,
          workspaceId: messages.workspaceId,
          conversationId: messages.conversationId,
          channelConnectionId: messages.channelConnectionId,
          direction: messages.direction,
          status: messages.deliveryStatus,
          errorCode: messages.errorCode,
          channelStatus: channelConnections.status,
        })
        .from(messages)
        .innerJoin(channelConnections, eq(channelConnections.id, messages.channelConnectionId))
        .where(eq(messages.id, messageId))
        .limit(1)
        .for("update", { of: messages });
      if (!row) throw AppError.notFound("Message", messageId);
      if (row.direction !== "outbound") throw AppError.badRequest("Only outbound messages can be retried");
      if (row.status !== "failed" && row.status !== "unknown") {
        throw new AppError("INVALID_STATUS_TRANSITION", `Message is ${row.status}; only failed sends can be retried`);
      }
      if (row.status === "unknown" && !body.confirmUnknown) {
        throw AppError.conflict("Delivery state is unknown; the message may already have been delivered. Confirm to retry anyway.", {
          requiresConfirmation: true,
        });
      }
      if (row.channelStatus !== "active") {
        throw new AppError("CHANNEL_NEEDS_REAUTH", "The channel is not active; the tenant must reconnect it before retrying");
      }
      await tx
        .update(messages)
        .set({ deliveryStatus: "queued", errorCode: null, errorMessage: null })
        .where(and(eq(messages.id, messageId), eq(messages.deliveryStatus, row.status)));
      await writeAdminAudit(tx, ctx, {
        workspaceId: row.workspaceId,
        action: "admin.delivery_retried",
        targetType: "message",
        targetId: messageId,
        diff: { before: { deliveryStatus: row.status, errorCode: row.errorCode }, after: { deliveryStatus: "queued" } },
      });
      return row;
    });

    const jobId = await this.queues.add(
      "outbound.send",
      {
        workspaceId: msg.workspaceId,
        messageId: msg.id,
        conversationId: msg.conversationId,
        channelConnectionId: msg.channelConnectionId,
        priority: 1,
        kind: "dm",
      },
      { jobId: `retry-${msg.id}-${Date.now()}`, priority: 1 },
    );
    return { messageId: msg.id, status: "queued", jobId };
  }
}
