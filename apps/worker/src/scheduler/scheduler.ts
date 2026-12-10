/**
 * Scheduler role: periodic platform tasks. Every scheduler instance arms the timers, but each tick runs only on the
 * instance that wins a Redis lock, so running two schedulers (e.g. during a rolling deploy) is safe.
 *
 *  - channel health checks + webhook resubscribe  hourly
 *  - usage rollup (today; yesterday after midnight) every 15 min
 *  - stale job sweeper                            every 5 min
 *  - WhatsApp template sync (status / quality / category drift, templates made in WhatsApp Manager)  every 6 h
 *    (webhooks deliver changes in real time; the sync repairs anything missed)
 */
import type { ChannelHealth } from "@ecom/contracts";
import {
  and,
  channelConnections,
  eq,
  inArray,
  isNotNull,
  isNull,
  knowledgeDocuments,
  knowledgeItems,
  loadWhatsAppTemplateDtos,
  lt,
  mediaAssets,
  messages,
  outboxEvents,
  playbookRuns,
  sql,
  upsertSyncedTemplates,
  webhookEvents,
  withSystem,
  withWorkspace,
} from "@ecom/db";
import { channelTokenAad, dhakaDate, encryptSecret } from "@ecom/shared";
import type { WorkerContext } from "../context.js";
import { toChannelConn } from "../domain/connections.js";
import { markChannelNeedsReauth } from "../domain/notify.js";
import { jobIds } from "../lib/queues.js";
import { Outbox } from "../lib/realtime.js";

const MIN = 60_000;

interface Task {
  name: string;
  everyMs: number;
  /** Delay before the first run after start. */
  initialDelayMs: number;
  run: () => Promise<void>;
}

export class Scheduler {
  private timers: NodeJS.Timeout[] = [];
  private inflight = new Set<Promise<void>>();
  private stopped = false;
  readonly lastRun = new Map<string, Date>();

  constructor(private readonly ctx: WorkerContext) {}

  private tasks(): Task[] {
    return [
      { name: "channel-health", everyMs: 60 * MIN, initialDelayMs: 2 * MIN, run: () => this.channelHealth() },
      { name: "usage-rollup", everyMs: 15 * MIN, initialDelayMs: 1 * MIN, run: () => this.usageRollup() },
      { name: "sweeper", everyMs: 5 * MIN, initialDelayMs: 30_000, run: () => this.sweep() },
      { name: "whatsapp-templates", everyMs: 6 * 60 * MIN, initialDelayMs: 5 * MIN, run: () => this.syncWhatsAppTemplates() },
    ];
  }

  start(): void {
    for (const task of this.tasks()) {
      const tick = () => {
        if (this.stopped) return;
        const p = this.runLocked(task).finally(() => this.inflight.delete(p));
        this.inflight.add(p);
      };
      this.timers.push(setTimeout(tick, task.initialDelayMs));
      this.timers.push(setInterval(tick, task.everyMs));
    }
    this.ctx.log.info("scheduler started");
  }

  async stop(): Promise<void> {
    this.stopped = true;
    for (const t of this.timers) clearTimeout(t);
    this.timers = [];
    await Promise.allSettled([...this.inflight]);
  }

  private async runLocked(task: Task): Promise<void> {
    const key = `${this.ctx.prefix}:w:sched:${task.name}`;
    const token = `${process.pid}:${Date.now()}`;
    // Lock slightly shorter than the interval so a crashed holder doesn't block the next tick.
    const ok = await this.ctx.redis.set(key, token, "PX", Math.max(10_000, task.everyMs - 5_000), "NX").catch(() => null);
    if (ok !== "OK") return;
    const started = Date.now();
    try {
      await task.run();
      this.lastRun.set(task.name, new Date());
      this.ctx.log.info({ task: task.name, ms: Date.now() - started }, "scheduled task done");
    } catch (err) {
      this.ctx.log.error({ task: task.name, err: (err as Error).message }, "scheduled task failed");
    }
  }

  /* ------------------------------ channel health ------------------------------ */

  async channelHealth(): Promise<void> {
    const { ctx } = this;
    const rows = await withSystem(ctx.db, (tx) =>
      tx
        .select()
        .from(channelConnections)
        .where(and(isNull(channelConnections.disconnectedAt), isNotNull(channelConnections.encryptedToken), inArray(channelConnections.status, ["active", "error", "needs_reauth"]))),
    );
    // A Page's webhook fields cover both its Messenger and its comments connection.
    const pageTypes = new Map<string, Set<string>>();
    for (const r of rows) {
      const key = `${r.workspaceId}:${r.externalId}`;
      if (!pageTypes.has(key)) pageTypes.set(key, new Set());
      pageTypes.get(key)!.add(r.type);
    }

    for (const row of rows) {
      if (this.stopped) return;
      try {
        const conn = toChannelConn(row, ctx.keyRing);
        const siblings = pageTypes.get(`${row.workspaceId}:${row.externalId}`) ?? new Set<string>();
        const outcome = await ctx.channels.checkHealth(conn, {
          scopes: row.scopes ?? [],
          tokenExpiresAt: row.tokenExpiresAt,
          lastEventAt: row.lastEventAt,
          lastErrorAt: row.lastErrorAt,
          lastError: row.lastError,
          features:
            row.type === "instagram"
              ? { messaging: true, comments: true }
              : { messaging: siblings.has("messenger"), comments: siblings.has("fb_comments") },
        });
        const health: ChannelHealth = { ...outcome.health, checkedAt: outcome.health.checkedAt ?? new Date().toISOString() };
        const changed = row.health?.level !== health.level;
        const outbox = new Outbox(row.workspaceId);

        await withWorkspace(ctx.db, row.workspaceId, async (tx) => {
          const patch: Partial<typeof channelConnections.$inferInsert> = { health, updatedAt: new Date() };
          if (outcome.webhookSubscribed !== null) patch.webhookSubscribed = outcome.webhookSubscribed || outcome.resubscribed;
          if (outcome.tokenExpiresAt) patch.tokenExpiresAt = outcome.tokenExpiresAt;
          if (outcome.refreshedToken) {
            patch.encryptedToken = encryptSecret(ctx.keyRing, outcome.refreshedToken.accessToken, channelTokenAad(row.workspaceId, row.id));
            patch.tokenExpiresAt = outcome.refreshedToken.expiresAt;
          }
          if (outcome.whatsappPhone) patch.settings = { ...(row.settings ?? {}), whatsappPhone: outcome.whatsappPhone };
          // A connection whose token works again returns to active.
          if (outcome.tokenValid === true && row.status !== "active") patch.status = "active";
          await tx
            .update(channelConnections)
            .set(patch)
            .where(and(eq(channelConnections.workspaceId, row.workspaceId), eq(channelConnections.id, row.id)));
          if (outcome.tokenValid === false) {
            const detail = health.checks.find((c) => c.key === "token_valid")?.detail ?? "token invalid";
            await markChannelNeedsReauth(tx, outbox, row.workspaceId, row.id, detail);
          }
          if (changed) {
            outbox.inbox({ type: "channel.health_changed", payload: { channelId: row.id, health } });
            outbox.admin({ type: "channel.health_changed", payload: { workspaceId: row.workspaceId, channelId: row.id, health } });
          }
          await outbox.flush(tx);
        });
        if (outcome.resubscribed) ctx.log.info({ channelId: row.id }, "webhooks resubscribed");
      } catch (err) {
        ctx.log.warn({ channelId: row.id, err: (err as Error).message }, "channel health check failed");
      }
    }
  }

  /* ---------------------------- whatsapp template sync ---------------------------- */

  async syncWhatsAppTemplates(): Promise<void> {
    const { ctx } = this;
    const rows = await withSystem(ctx.db, (tx) =>
      tx
        .select()
        .from(channelConnections)
        .where(
          and(
            eq(channelConnections.type, "whatsapp"),
            eq(channelConnections.status, "active"),
            isNull(channelConnections.disconnectedAt),
            isNotNull(channelConnections.encryptedToken),
            isNotNull(channelConnections.externalParentId),
          ),
        ),
    );
    let changed = 0;
    for (const row of rows) {
      if (this.stopped) return;
      try {
        const conn = toChannelConn(row, ctx.keyRing);
        const remote = await ctx.channels.listWhatsAppTemplates(conn);
        await withWorkspace(ctx.db, row.workspaceId, async (tx) => {
          const r = await upsertSyncedTemplates(tx, { workspaceId: row.workspaceId, channelConnectionId: row.id, wabaId: row.externalParentId!, remote });
          changed += r.changedIds.length + r.removedIds.length;
          const outbox = new Outbox(row.workspaceId);
          for (const dto of await loadWhatsAppTemplateDtos(tx, row.workspaceId, r.changedIds)) outbox.inbox({ type: "whatsapp_template.updated", payload: dto });
          for (const templateId of r.removedIds) outbox.inbox({ type: "whatsapp_template.removed", payload: { templateId, channelConnectionId: row.id } });
          await outbox.flush(tx);
        });
      } catch (err) {
        ctx.log.warn({ channelId: row.id, err: (err as Error).message }, "whatsapp template sync failed");
      }
    }
    if (changed > 0) ctx.log.info({ connections: rows.length, changed }, "whatsapp templates synced");
  }

  /* -------------------------------- usage rollup ------------------------------- */

  async usageRollup(): Promise<void> {
    const now = new Date();
    const today = dhakaDate(now);
    const slot = Math.floor(now.getTime() / (15 * MIN));
    await this.ctx.producer.add("usage.rollup", { date: today }, { jobId: `rollup-${today}-${slot}` });
    // During the first hour of the Dhaka day, also finalize yesterday.
    const yesterday = dhakaDate(new Date(now.getTime() - 60 * MIN));
    if (yesterday !== today) await this.ctx.producer.add("usage.rollup", { date: yesterday }, { jobId: `rollup-${yesterday}-final-${slot}` });
  }

  /* ------------------------------------ sweeper ----------------------------------- */

  async sweep(): Promise<void> {
    const { ctx } = this;
    const now = Date.now();
    const ago = (ms: number) => new Date(now - ms);

    const found = await withSystem(ctx.db, async (tx) => {
      const events = await tx
        .select({ id: webhookEvents.id, provider: webhookEvents.provider, receivedAt: webhookEvents.receivedAt })
        .from(webhookEvents)
        .where(and(inArray(webhookEvents.status, ["received", "processing"]), lt(webhookEvents.receivedAt, ago(10 * MIN)), lt(webhookEvents.attempts, 10)))
        .limit(500);
      const queued = await tx
        .select({
          id: messages.id,
          workspaceId: messages.workspaceId,
          conversationId: messages.conversationId,
          channelConnectionId: messages.channelConnectionId,
          senderType: messages.senderType,
          contentType: sql<string>`${messages.content} ->> 'type'`,
        })
        .from(messages)
        .where(and(eq(messages.deliveryStatus, "queued"), lt(messages.updatedAt, ago(5 * MIN)), lt(messages.createdAt, ago(5 * MIN))))
        .limit(500);
      // Sends interrupted mid-flight (worker died after the claim): surface them instead of retrying blindly.
      const interrupted = await tx
        .update(messages)
        .set({ errorCode: "send_interrupted", errorMessage: "Delivery could not be confirmed", updatedAt: new Date() })
        .where(and(eq(messages.deliveryStatus, "unknown"), isNull(messages.errorCode), lt(messages.updatedAt, ago(10 * MIN))))
        .returning({ id: messages.id, workspaceId: messages.workspaceId, conversationId: messages.conversationId, clientMessageId: messages.clientMessageId });
      const media = await tx
        .select({ id: mediaAssets.id, workspaceId: mediaAssets.workspaceId, sourceUrl: mediaAssets.sourceUrl, kind: mediaAssets.kind })
        .from(mediaAssets)
        .where(and(eq(mediaAssets.status, "pending"), isNotNull(mediaAssets.sourceUrl), lt(mediaAssets.createdAt, ago(15 * MIN)), sql`${mediaAssets.createdAt} > now() - interval '2 days'`))
        .limit(200);
      const docs = await tx
        .select({ id: knowledgeDocuments.id, workspaceId: knowledgeDocuments.workspaceId })
        .from(knowledgeDocuments)
        .where(and(inArray(knowledgeDocuments.status, ["uploaded", "processing"]), lt(knowledgeDocuments.updatedAt, ago(30 * MIN))))
        .limit(100);
      const items = await tx
        .select({ id: knowledgeItems.id, workspaceId: knowledgeItems.workspaceId, updatedAt: knowledgeItems.updatedAt })
        .from(knowledgeItems)
        .where(and(eq(knowledgeItems.embeddingStatus, "pending"), lt(knowledgeItems.updatedAt, ago(15 * MIN))))
        .limit(500);
      await tx
        .update(playbookRuns)
        .set({ status: "failed", error: "stale", finishedAt: new Date() })
        .where(and(eq(playbookRuns.status, "pending"), lt(playbookRuns.createdAt, ago(60 * MIN))));
      await tx.delete(outboxEvents).where(and(isNotNull(outboxEvents.publishedAt), lt(outboxEvents.publishedAt, ago(3 * 24 * 60 * MIN))));
      return { events, queued, interrupted, media, docs, items };
    });

    for (const e of found.events) {
      await ctx.producer.add("inbound.event", { webhookEventId: e.id, provider: e.provider, receivedAt: e.receivedAt.toISOString(), replay: false }, { jobId: jobIds.inbound(e.id) });
    }
    for (const m of found.queued) {
      const priority = m.senderType === "agent" ? 1 : m.senderType === "ai" ? 2 : 3;
      await ctx.producer.add(
        "outbound.send",
        {
          workspaceId: m.workspaceId,
          messageId: m.id,
          conversationId: m.conversationId,
          channelConnectionId: m.channelConnectionId,
          priority,
          kind: m.contentType === "template" ? "whatsapp_template" : "dm",
        },
        { jobId: jobIds.outbound(m.id), priority },
      );
    }
    for (const m of found.interrupted) {
      await ctx.realtime.publishConversation(m.conversationId, {
        type: "message.updated",
        payload: { messageId: m.id, clientMessageId: m.clientMessageId, deliveryStatus: "unknown", error: { code: "send_interrupted", message: "Delivery could not be confirmed" } },
      });
    }
    for (const a of found.media) {
      if (!a.sourceUrl) continue;
      const messageId = await withWorkspace(ctx.db, a.workspaceId, async (tx) => {
        const [m] = await tx
          .select({ id: messages.id })
          .from(messages)
          .where(and(eq(messages.workspaceId, a.workspaceId), sql`${messages.content} -> 'attachments' @> ${JSON.stringify([{ mediaAssetId: a.id }])}::jsonb`))
          .limit(1);
        return m?.id;
      });
      await ctx.producer.add(
        "media.rehost",
        { workspaceId: a.workspaceId, mediaAssetId: a.id, sourceUrl: a.sourceUrl, ...(messageId ? { messageId } : {}), transcribe: false },
        { jobId: jobIds.media(a.id) },
      );
    }
    for (const d of found.docs) {
      await ctx.producer.add("knowledge.embed", { workspaceId: d.workspaceId, target: { kind: "document", documentId: d.id } }, { jobId: jobIds.embedDocument(d.id) });
    }
    for (const i of found.items) {
      await ctx.producer.add(
        "knowledge.embed",
        { workspaceId: i.workspaceId, target: { kind: "item", itemId: i.id } },
        { jobId: jobIds.embedItem(i.id, String(i.updatedAt.getTime())) },
      );
    }

    const total = found.events.length + found.queued.length + found.interrupted.length + found.media.length + found.docs.length + found.items.length;
    if (total > 0) {
      ctx.log.info(
        { webhooks: found.events.length, queued: found.queued.length, interrupted: found.interrupted.length, media: found.media.length, docs: found.docs.length, items: found.items.length },
        "sweeper re-enqueued stale work",
      );
    }
  }
}
