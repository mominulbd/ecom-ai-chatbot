/**
 * inbound.event: one raw webhook_events row -> normalized items -> tenant writes.
 *
 * Idempotency (research/10 §4.2):
 *  1. ingest dedupes exact redeliveries by body hash (webhook_events.dedupe_key);
 *  2. every message insert is ON CONFLICT DO NOTHING on (channel_connection_id, external_id), comments on
 *     (channel_connection_id, external_id); statuses are monotonic upserts;
 *  3. side effects (unread, AI turn, welcome, media) run only when the insert created the row (domain/inbound-plan).
 * Ordering: a transaction-level advisory lock per (connection, customer) serializes events of one thread.
 */
import { UnrecoverableError, type Job } from "bullmq";
import { InboundEventJob, PLAYBOOK_CONFIG_SCHEMAS, type Attachment, type MessageContent, type MessagingChannel } from "@ecom/contracts";
import {
  aiSettings,
  and,
  channelConnections,
  comments,
  contactIdentities,
  contacts,
  conversations,
  desc,
  eq,
  gte,
  inArray,
  isNull,
  lte,
  mediaAssets,
  messages,
  ne,
  playbooks,
  sql,
  loadWhatsAppTemplateDtos,
  qualityOf,
  webhookEvents,
  whatsappTemplates,
  withSystem,
  withWorkspace,
  workspaces,
  type Tx,
} from "@ecom/db";
import type { WorkerContext } from "../context.js";
import { commentReplyMarker } from "../domain/comment-replies.js";
import { AccountResolver, loadConnection, toChannelConn, type ResolvedAccount } from "../domain/connections.js";
import { commentAction, nextDeliveryStatus, planInboundMessage } from "../domain/inbound-plan.js";
import { notifyMembers } from "../domain/notify.js";
import { applyOrderPostback, parseOrderPostback } from "../domain/orders.js";
import { loadCommentDto, loadConversationListItem, previewText, toMessageDto } from "../domain/serialize.js";
import { incrementUsage, USAGE_METRICS } from "../domain/usage.js";
import { aiReplyJobOptions, jobIds } from "../lib/queues.js";
import { Outbox } from "../lib/realtime.js";
import { messageMediaKey } from "../lib/storage.js";
import type { NormalizedEvent, UserProfile } from "../ports/channels.js";

type MessageEvent = Extract<NormalizedEvent, { kind: "message" }>;
type StatusEvent = Extract<NormalizedEvent, { kind: "status" }>;
type CommentEvent = Extract<NormalizedEvent, { kind: "comment" }>;
type TemplateEvent = Extract<NormalizedEvent, { kind: "template" }>;
type ConversationRow = typeof conversations.$inferSelect;

const CHANNEL_LABEL: Record<MessagingChannel, string> = { messenger: "Messenger", instagram: "Instagram", whatsapp: "WhatsApp" };

export function createInboundProcessor(ctx: WorkerContext) {
  const resolver = new AccountResolver(ctx.db);

  return async function processInbound(job: Job): Promise<{ items: number; handled: number; status: string }> {
    const data = InboundEventJob.parse(job.data);
    const log = ctx.log.child({ webhookEventId: data.webhookEventId, provider: data.provider });

    const ev = await withSystem(ctx.db, async (tx) => {
      const rows = await tx.select().from(webhookEvents).where(eq(webhookEvents.id, data.webhookEventId)).limit(1);
      const row = rows[0];
      if (!row) return null;
      if ((row.status === "processed" || row.status === "ignored") && !data.replay) return { row, skip: true };
      await tx
        .update(webhookEvents)
        .set({ status: "processing", attempts: sql`${webhookEvents.attempts} + 1`, lastAttemptAt: new Date() })
        .where(eq(webhookEvents.id, row.id));
      return { row, skip: false };
    });
    if (!ev) {
      log.warn("webhook event not found");
      return { items: 0, handled: 0, status: "missing" };
    }
    if (ev.skip) return { items: 0, handled: 0, status: ev.row.status };

    let items: NormalizedEvent[];
    try {
      items = ctx.channels.normalizeWebhook(data.provider, ev.row.body);
    } catch (err) {
      // Normalization is deterministic: retrying the same body can't succeed.
      await markEvent(ctx, ev.row.id, "failed", null, `normalize: ${(err as Error).message}`);
      await ctx.realtime.publishAdmin({ type: "webhook.failed", payload: { eventId: ev.row.id, provider: data.provider, error: (err as Error).message } });
      throw new UnrecoverableError(`normalize failed: ${(err as Error).message}`);
    }

    let handled = 0;
    let workspaceId: string | null = null;
    try {
      for (const item of items) {
        if (item.kind === "ignored") continue;
        if (item.kind === "template") {
          const touched = await handleTemplate(ctx, item);
          if (touched.length > 0) {
            workspaceId = touched[0] ?? workspaceId;
            handled++;
          } else log.debug({ metaTemplateId: item.metaTemplateId }, "template event for unknown template dropped");
          continue;
        }
        const account = await resolver.resolve(accountTypes(item), item.accountExternalId);
        if (!account) {
          log.debug({ account: item.accountExternalId, kind: item.kind }, "event for unknown/disconnected account dropped");
          continue;
        }
        workspaceId = account.workspaceId;
        if (item.kind === "message") await handleMessage(ctx, account, item);
        else if (item.kind === "status") await handleStatus(ctx, account, item);
        else await handleComment(ctx, account, item);
        handled++;
      }
    } catch (err) {
      const attempts = job.opts.attempts ?? 1;
      const final = job.attemptsMade + 1 >= attempts;
      await markEvent(ctx, ev.row.id, final ? "failed" : "received", workspaceId, (err as Error).message);
      if (final) {
        await ctx.realtime.publishAdmin({ type: "webhook.failed", payload: { eventId: ev.row.id, provider: data.provider, error: (err as Error).message } });
      }
      throw err;
    }

    const status = handled > 0 ? "processed" : "ignored";
    await markEvent(ctx, ev.row.id, status, workspaceId, null);
    return { items: items.length, handled, status };
  };
}

function accountTypes(item: Exclude<NormalizedEvent, { kind: "ignored" | "template" }>): Array<"messenger" | "instagram" | "whatsapp" | "fb_comments"> {
  if (item.kind === "comment") return [item.channel];
  return [item.channel];
}

/** Statuses whose Meta reason is worth showing (rejection / pause / disable details). */
const REASON_STATUSES = new Set(["REJECTED", "PAUSED", "DISABLED", "FLAGGED", "LIMIT_EXCEEDED"]);

/**
 * message_template_status_update / _quality_update / template_category_update: updates every row with this Meta
 * template id (a WABA's template can be linked through several phone-number connections), then publishes
 * `whatsapp_template.updated` to the workspace inbox channel. Stale status events (older than the stored change)
 * are skipped. Returns the workspaces touched.
 */
export async function handleTemplate(ctx: WorkerContext, item: TemplateEvent): Promise<string[]> {
  const rows = await withSystem(ctx.db, async (tx) => {
    const byId = await tx
      .select({ id: whatsappTemplates.id, workspaceId: whatsappTemplates.workspaceId })
      .from(whatsappTemplates)
      .where(eq(whatsappTemplates.metaTemplateId, item.metaTemplateId));
    if (byId.length > 0 || !item.name || !item.language) return byId;
    return tx
      .select({ id: whatsappTemplates.id, workspaceId: whatsappTemplates.workspaceId })
      .from(whatsappTemplates)
      .where(and(eq(whatsappTemplates.wabaId, item.accountExternalId), eq(whatsappTemplates.name, item.name), eq(whatsappTemplates.language, item.language)));
  });
  const touched = new Set<string>();
  for (const row of rows) {
    const ws = row.workspaceId;
    const outbox = new Outbox(ws);
    const changed = await withWorkspace(ctx.db, ws, async (tx) => {
      const patch: Partial<typeof whatsappTemplates.$inferInsert> = { updatedAt: new Date() };
      const where = [eq(whatsappTemplates.workspaceId, ws), eq(whatsappTemplates.id, row.id)];
      if (item.update === "status") {
        if (!item.status) {
          ctx.log.warn({ rawStatus: item.rawStatus, metaTemplateId: item.metaTemplateId }, "unknown template status ignored");
          return false;
        }
        patch.status = item.status;
        patch.rejectedReason = REASON_STATUSES.has(item.status) ? item.reason : null;
        patch.statusUpdatedAt = item.timestamp;
        where.push(sql`(${whatsappTemplates.statusUpdatedAt} is null or ${whatsappTemplates.statusUpdatedAt} <= ${item.timestamp})`);
      } else if (item.update === "quality") {
        patch.qualityRating = qualityOf(item.qualityRating);
      } else {
        if (!item.category) return false;
        patch.category = item.category;
      }
      const updated = await tx
        .update(whatsappTemplates)
        .set(patch)
        .where(and(...where))
        .returning({ id: whatsappTemplates.id });
      if (updated.length === 0) return false;
      const [dto] = await loadWhatsAppTemplateDtos(tx, ws, [row.id]);
      if (dto) outbox.inbox({ type: "whatsapp_template.updated", payload: dto });
      await outbox.flush(tx);
      return true;
    });
    if (changed) touched.add(ws);
  }
  return [...touched];
}

async function markEvent(ctx: WorkerContext, id: string, status: "processed" | "ignored" | "failed" | "received", workspaceId: string | null, error: string | null): Promise<void> {
  await withSystem(ctx.db, (tx) =>
    tx
      .update(webhookEvents)
      .set({
        status,
        error: error ? error.slice(0, 2000) : null,
        ...(workspaceId ? { workspaceId } : {}),
        ...(status === "processed" || status === "ignored" ? { processedAt: new Date() } : {}),
      })
      .where(eq(webhookEvents.id, id)),
  );
}

/** Serializes all events of one (connection, external user) thread for the rest of the transaction. */
async function lockThread(tx: Tx, connectionId: string, externalUserId: string): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`thread:${connectionId}:${externalUserId}`}, 0))`);
}

async function touchConnection(tx: Tx, workspaceId: string, connectionId: string, at: Date): Promise<void> {
  // Only write when the stored value is older than a minute (keeps hot pages from rewriting the row per message).
  await tx
    .update(channelConnections)
    .set({ lastEventAt: at })
    .where(
      and(
        eq(channelConnections.workspaceId, workspaceId),
        eq(channelConnections.id, connectionId),
        sql`(${channelConnections.lastEventAt} is null or ${channelConnections.lastEventAt} < ${new Date(at.getTime() - 60_000)})`,
      ),
    );
}

/* ---------------------------------- messages ---------------------------------- */

async function handleMessage(ctx: WorkerContext, account: ResolvedAccount, e: MessageEvent): Promise<void> {
  const ws = account.workspaceId;

  if (e.isEcho && e.echoIsOwn) {
    await reconcileOwnEcho(ctx, account, e);
    return;
  }

  // Profile lookup happens outside the transaction (network call) and only for unknown identities.
  const profile = await prefetchProfile(ctx, account, e);

  const outbox = new Outbox(ws);
  await withWorkspace(ctx.db, ws, async (tx) => {
    await lockThread(tx, account.id, e.customerExternalId);

    const conn = await loadConnection(tx, ws, account.id);
    if (!conn || conn.disconnectedAt) return;

    // 1. Identity + contact.
    const { identityId, contactId, identityIsNew } = await upsertIdentity(tx, ws, account.id, e, profile);

    // 2. Conversation (one non-closed thread per identity).
    const { conv, isNew: convIsNew } = await findOrCreateConversation(tx, ws, account.id, e.channel, contactId, identityId);

    // 3. Message (idempotent on provider id).
    const content = stripMediaUrls(e.content);
    const inserted = await tx
      .insert(messages)
      .values({
        workspaceId: ws,
        conversationId: conv.id,
        channelConnectionId: account.id,
        direction: e.isEcho ? "outbound" : "inbound",
        senderType: e.isEcho ? "agent" : "customer",
        origin: e.isEcho ? (e.echoOrigin ?? "page_inbox") : null,
        content,
        text: e.text ?? previewText(content, 4000),
        externalId: e.externalMessageId,
        deliveryStatus: e.isEcho ? "sent" : "delivered",
        sentAt: e.timestamp,
      })
      .onConflictDoNothing({ target: [messages.channelConnectionId, messages.externalId], where: sql`external_id is not null` })
      .returning();
    const msg = inserted[0] ?? null;

    // 4. Settings that drive the plan.
    const [settings] = await tx.select().from(aiSettings).where(eq(aiSettings.workspaceId, ws)).limit(1);
    const [welcomeRow] = await tx
      .select()
      .from(playbooks)
      .where(and(eq(playbooks.workspaceId, ws), eq(playbooks.key, "welcome")))
      .limit(1);
    const [wsRow] = await tx.select({ status: workspaces.status }).from(workspaces).where(eq(workspaces.id, ws)).limit(1);
    const welcomeCfg = welcomeRow ? PLAYBOOK_CONFIG_SCHEMAS.welcome.safeParse(welcomeRow.config) : null;
    const orderPostback = !e.isEcho && !e.suppressAutomation ? parseOrderPostback(e.postbackPayload) : null;

    const hasAudio = e.attachments.some((a) => a.kind === "audio");
    const hasRemoteMedia = e.attachments.some((a) => !!a.sourceUrl);
    const plan = planInboundMessage({
      inserted: msg !== null,
      isEcho: e.isEcho,
      echoIsOwnApp: false,
      suppressAutomation: e.suppressAutomation,
      handledPostback: orderPostback !== null,
      timestamp: e.timestamp,
      hasText: !!e.text?.trim(),
      hasAudio,
      hasRemoteMedia,
      conversation: { isNew: convIsNew, status: conv.status, aiMode: conv.aiMode, lastCustomerMessageAt: conv.lastCustomerMessageAt },
      identityIsNew,
      ai: {
        workspaceActive: wsRow?.status === "active",
        settingsEnabled: settings?.enabled ?? false,
        channelEnabled: (settings?.channels?.[e.channel] ?? true) && conn.aiEnabled && conn.status === "active",
        voiceNotesEnabled: settings?.voiceNotesEnabled ?? false,
      },
      welcome: {
        enabled: !!welcomeRow?.enabled && !!welcomeCfg?.success,
        channelIncluded: welcomeCfg?.success ? welcomeCfg.data.channels.includes(e.channel) : false,
        aiContinues: welcomeCfg?.success ? welcomeCfg.data.aiContinues : true,
      },
    });

    if (plan.duplicate || !msg) return;

    // 5. Media: create pending assets and link them into the message content.
    let finalMsg = msg;
    if (plan.rehostMedia) {
      const linked = await createMediaAssets(tx, ctx, ws, msg.id, content, e.attachments);
      if (linked) {
        const [updated] = await tx.update(messages).set({ content: linked.content }).where(and(eq(messages.workspaceId, ws), eq(messages.id, msg.id))).returning();
        if (updated) finalMsg = updated;
        for (const asset of linked.assets) {
          outbox.job(
            "media.rehost",
            { workspaceId: ws, mediaAssetId: asset.id, sourceUrl: asset.sourceUrl, messageId: msg.id, transcribe: asset.kind === "audio" && plan.transcribe },
            { jobId: jobIds.media(asset.id) },
          );
        }
      }
    }

    // 6. Conversation bookkeeping.
    const isLatest = !conv.lastMessageAt || e.timestamp.getTime() >= conv.lastMessageAt.getTime();
    const patch: Partial<typeof conversations.$inferInsert> = { updatedAt: new Date() };
    if (isLatest) {
      patch.lastMessageAt = e.timestamp;
      patch.lastMessagePreview = previewText(finalMsg.content);
      patch.lastMessageDirection = e.isEcho ? "outbound" : "inbound";
    }
    if (plan.lastCustomerMessageAt) patch.lastCustomerMessageAt = plan.lastCustomerMessageAt;
    if (plan.reopen) patch.status = "open";
    if (plan.pauseAi) {
      patch.aiMode = "human";
      patch.aiPausedReason = plan.pauseAi.reason;
    }
    await tx
      .update(conversations)
      .set({ ...patch, ...(plan.bumpUnread ? { unreadCount: sql`${conversations.unreadCount} + 1` } : {}) })
      .where(and(eq(conversations.workspaceId, ws), eq(conversations.id, conv.id)));

    outbox.conversation(conv.id, { type: "message.created", payload: toMessageDto(finalMsg) });

    if (plan.pauseAi) {
      const [sys] = await tx
        .insert(messages)
        .values({
          workspaceId: ws,
          conversationId: conv.id,
          channelConnectionId: account.id,
          direction: "outbound",
          senderType: "system",
          origin: "system",
          content: { type: "event", event: "ai_paused_echo", params: { origin: e.echoOrigin ?? "page_inbox" } },
          text: null,
          deliveryStatus: "sent",
          sentAt: new Date(e.timestamp.getTime() + 1),
        })
        .returning();
      if (sys) outbox.conversation(conv.id, { type: "message.created", payload: toMessageDto(sys) });
      outbox.conversation(conv.id, {
        type: "conversation.state",
        payload: { conversationId: conv.id, status: patch.status ?? conv.status, aiMode: "human", assigneeId: conv.assigneeUserId, handoffReason: conv.handoffReason },
      });
    }

    // 7. Automation.
    if (plan.runWelcome) {
      const dedupeKey = `welcome:${identityId}`;
      outbox.job(
        "playbook.run",
        { workspaceId: ws, playbookKey: "welcome", trigger: { type: "first_contact", conversationId: conv.id, messageId: msg.id }, dedupeKey },
        { jobId: jobIds.playbook(ws, dedupeKey) },
      );
    }
    if (plan.aiReply) {
      outbox.job(
        "ai.reply",
        { workspaceId: ws, conversationId: conv.id, triggerMessageId: msg.id, reason: e.postbackPayload ? "postback" : "inbound" },
        aiReplyJobOptions(conv.id, plan.aiReply.delayMs),
      );
    }

    // Deterministic order confirmation / cancellation (never parsed by the LLM).
    if (orderPostback) {
      const [wsLocale] = await tx.select({ locale: workspaces.defaultLocale }).from(workspaces).where(eq(workspaces.id, ws)).limit(1);
      const locale = wsLocale?.locale === "en" ? "en" : "bn";
      const outcome = await applyOrderPostback(tx, outbox, ws, { conversationId: conv.id, contactId, action: orderPostback.action, orderId: orderPostback.orderId, locale });
      const content: MessageContent =
        outcome.kind === "confirmed"
          ? { type: "order_confirmation", text: outcome.text, orderId: outcome.orderId, orderNumber: outcome.number, totalMinor: outcome.totalMinor, confirmed: true }
          : { type: "text", text: outcome.text };
      const replyAt = new Date(Math.max(Date.now(), e.timestamp.getTime() + 1));
      const [reply] = await tx
        .insert(messages)
        .values({
          workspaceId: ws,
          conversationId: conv.id,
          channelConnectionId: account.id,
          direction: "outbound",
          senderType: "system",
          origin: "order",
          content,
          text: outcome.text,
          deliveryStatus: "queued",
          idempotencyKey: `order-postback:${msg.id}`,
          sentAt: replyAt,
        })
        .onConflictDoNothing()
        .returning();
      if (reply) {
        outbox.conversation(conv.id, { type: "message.created", payload: toMessageDto(reply) });
        outbox.job(
          "outbound.send",
          { workspaceId: ws, messageId: reply.id, conversationId: conv.id, channelConnectionId: account.id, priority: 1, kind: "dm" },
          { jobId: jobIds.outbound(reply.id), priority: 1 },
        );
        await tx
          .update(conversations)
          .set({ lastMessageAt: replyAt, lastMessagePreview: outcome.text.slice(0, 140), lastMessageDirection: "outbound" })
          .where(and(eq(conversations.workspaceId, ws), eq(conversations.id, conv.id)));
      }
      if (outcome.kind === "insufficient_stock") {
        await tx
          .update(conversations)
          .set({ aiMode: "human", aiPausedReason: "handoff", handoffReason: "stock_issue", handoffAt: new Date() })
          .where(and(eq(conversations.workspaceId, ws), eq(conversations.id, conv.id)));
        const [who] = await tx.select({ name: contacts.displayName }).from(contacts).where(and(eq(contacts.workspaceId, ws), eq(contacts.id, contactId))).limit(1);
        outbox.inbox({ type: "handoff.requested", payload: { conversationId: conv.id, reason: "stock_issue", contactName: who?.name ?? "" } });
        outbox.conversation(conv.id, {
          type: "conversation.state",
          payload: { conversationId: conv.id, status: patch.status ?? conv.status, aiMode: "human", assigneeId: conv.assigneeUserId, handoffReason: "stock_issue" },
        });
        await notifyMembers(tx, outbox, ws, {
          kind: "handoff",
          titleKey: "notifications.handoff",
          params: { contactName: who?.name ?? "", reason: "stock_issue" },
          href: `/inbox/${conv.id}`,
          assigneeUserId: conv.assigneeUserId,
        });
      }
    }

    if (plan.countMessageIn) await incrementUsage(tx, ws, USAGE_METRICS.messagesIn, 1, e.timestamp);
    if (plan.countMessageOut) await incrementUsage(tx, ws, USAGE_METRICS.messagesOut, 1, e.timestamp);
    await touchConnection(tx, ws, account.id, new Date());

    const item = await loadConversationListItem(tx, ws, conv.id);
    if (item) outbox.inbox({ type: "conversation.upserted", payload: item });
    await outbox.flush(tx);
  });
}

async function prefetchProfile(ctx: WorkerContext, account: ResolvedAccount, e: MessageEvent): Promise<UserProfile | null> {
  if (e.profile?.name) return e.profile;
  const known = await withWorkspace(ctx.db, account.workspaceId, async (tx) => {
    const rows = await tx
      .select({ id: contactIdentities.id })
      .from(contactIdentities)
      .where(
        and(
          eq(contactIdentities.workspaceId, account.workspaceId),
          eq(contactIdentities.channelConnectionId, account.id),
          eq(contactIdentities.externalUserId, e.customerExternalId),
        ),
      )
      .limit(1);
    if (rows[0]) return { known: true as const, conn: null };
    return { known: false as const, conn: await loadConnection(tx, account.workspaceId, account.id) };
  });
  if (known.known || !known.conn) return e.profile;
  try {
    const conn = toChannelConn(known.conn, ctx.keyRing);
    return (await ctx.channels.getUserProfile(conn, e.customerExternalId)) ?? e.profile;
  } catch (err) {
    ctx.log.debug({ err: (err as Error).message }, "profile lookup failed; using fallback name");
    return e.profile;
  }
}

async function upsertIdentity(
  tx: Tx,
  ws: string,
  connectionId: string,
  e: MessageEvent,
  profile: UserProfile | null,
): Promise<{ identityId: string; contactId: string; identityIsNew: boolean }> {
  const existing = await tx
    .select({ id: contactIdentities.id, contactId: contactIdentities.contactId, username: contactIdentities.username })
    .from(contactIdentities)
    .where(and(eq(contactIdentities.workspaceId, ws), eq(contactIdentities.channelConnectionId, connectionId), eq(contactIdentities.externalUserId, e.customerExternalId)))
    .limit(1);
  const found = existing[0];
  if (found) {
    if (!e.isEcho || (profile?.username && !found.username)) {
      await tx
        .update(contactIdentities)
        .set({
          ...(!e.isEcho ? { lastInboundAt: e.timestamp } : {}),
          ...(profile?.username && !found.username ? { username: profile.username } : {}),
          updatedAt: new Date(),
        })
        .where(and(eq(contactIdentities.workspaceId, ws), eq(contactIdentities.id, found.id)));
    }
    if (!e.isEcho) {
      await tx
        .update(contacts)
        .set({ lastSeenAt: e.timestamp })
        .where(and(eq(contacts.workspaceId, ws), eq(contacts.id, found.contactId)));
    }
    return { identityId: found.id, contactId: found.contactId, identityIsNew: false };
  }

  const displayName =
    profile?.name?.trim() || profile?.username?.trim() || `${CHANNEL_LABEL[e.channel]} ${e.customerExternalId.slice(-4)}`;
  const phone = e.channel === "whatsapp" ? waIdToBdPhone(e.customerExternalId) : null;
  const [contact] = await tx
    .insert(contacts)
    .values({ workspaceId: ws, displayName, avatarUrl: profile?.avatarUrl ?? null, phone, lastSeenAt: e.isEcho ? null : e.timestamp })
    .returning({ id: contacts.id });
  if (!contact) throw new Error("contact insert failed");
  const [identity] = await tx
    .insert(contactIdentities)
    .values({
      workspaceId: ws,
      contactId: contact.id,
      channelConnectionId: connectionId,
      channelType: e.channel,
      externalUserId: e.customerExternalId,
      username: profile?.username ?? null,
      profile: profile ? { name: profile.name, avatarUrl: profile.avatarUrl } : {},
      lastInboundAt: e.isEcho ? null : e.timestamp,
    })
    .returning({ id: contactIdentities.id });
  if (!identity) throw new Error("identity insert failed");
  // An echo to a never-seen customer (admin wrote first from Page Inbox) is not a "first contact" for the welcome.
  return { identityId: identity.id, contactId: contact.id, identityIsNew: !e.isEcho };
}

/** WhatsApp wa_id "8801712345678" -> "01712345678" (BD mobiles only; other countries stay unset). */
export function waIdToBdPhone(waId: string): string | null {
  const digits = waId.replace(/\D/g, "");
  if (/^8801[3-9]\d{8}$/.test(digits)) return digits.slice(2);
  return null;
}

async function findOrCreateConversation(
  tx: Tx,
  ws: string,
  connectionId: string,
  channel: MessagingChannel,
  contactId: string,
  identityId: string,
): Promise<{ conv: ConversationRow; isNew: boolean }> {
  const open = await tx
    .select()
    .from(conversations)
    .where(and(eq(conversations.workspaceId, ws), eq(conversations.contactIdentityId, identityId), ne(conversations.status, "closed")))
    .limit(1);
  if (open[0]) return { conv: open[0], isNew: false };
  const [created] = await tx
    .insert(conversations)
    .values({ workspaceId: ws, contactId, contactIdentityId: identityId, channelConnectionId: connectionId, channel, status: "open", aiMode: "ai" })
    .returning();
  if (!created) throw new Error("conversation insert failed");
  return { conv: created, isNew: true };
}

/** Webhook attachments carry expiring CDN urls: never store them as display urls. */
function stripMediaUrls(content: MessageContent): MessageContent {
  if (content.type !== "media") return content;
  return { ...content, attachments: content.attachments.map((a) => ({ ...a, url: null, mediaAssetId: null })) };
}

async function createMediaAssets(
  tx: Tx,
  ctx: WorkerContext,
  ws: string,
  messageId: string,
  content: MessageContent,
  attachments: MessageEvent["attachments"],
): Promise<{ content: MessageContent; assets: Array<{ id: string; sourceUrl: string; kind: string }> } | null> {
  const assets: Array<{ id: string; sourceUrl: string; kind: string }> = [];
  const ids: Array<string | null> = [];
  for (const a of attachments) {
    if (!a.sourceUrl || a.kind === "sticker") {
      ids.push(null);
      continue;
    }
    const kind = a.kind === "file" ? "file" : a.kind;
    const mimeType = a.mimeType ?? defaultMime(kind);
    const [row] = await tx
      .insert(mediaAssets)
      .values({
        workspaceId: ws,
        kind,
        purpose: "message_attachment",
        bucket: ctx.storage.bucket,
        storageKey: `pending/${messageId}/${ids.length}`,
        fileName: a.fileName,
        mimeType,
        sizeBytes: a.sizeBytes ?? 0,
        sourceUrl: a.sourceUrl,
        status: "pending",
      })
      .returning({ id: mediaAssets.id });
    if (!row) throw new Error("media asset insert failed");
    // Final key known now that the id exists.
    await tx
      .update(mediaAssets)
      .set({ storageKey: messageMediaKey(ws, row.id, mimeType) })
      .where(and(eq(mediaAssets.workspaceId, ws), eq(mediaAssets.id, row.id)));
    ids.push(row.id);
    assets.push({ id: row.id, sourceUrl: a.sourceUrl, kind });
  }
  if (assets.length === 0) return null;
  if (content.type !== "media") return { content, assets };
  const linked: Attachment[] = content.attachments.map((att, i) => ({ ...att, mediaAssetId: ids[i] ?? att.mediaAssetId }));
  return { content: { ...content, attachments: linked }, assets };
}

function defaultMime(kind: string): string {
  switch (kind) {
    case "image":
      return "image/jpeg";
    case "audio":
      return "audio/mp4";
    case "video":
      return "video/mp4";
    default:
      return "application/octet-stream";
  }
}

/** Our own send came back as an echo: make sure the stored message has its provider id and is marked sent. */
async function reconcileOwnEcho(ctx: WorkerContext, account: ResolvedAccount, e: MessageEvent): Promise<void> {
  const ws = account.workspaceId;
  const outbox = new Outbox(ws);
  await withWorkspace(ctx.db, ws, async (tx) => {
    await lockThread(tx, account.id, e.customerExternalId);
    const [byId] = await tx
      .select()
      .from(messages)
      .where(and(eq(messages.workspaceId, ws), eq(messages.channelConnectionId, account.id), eq(messages.externalId, e.externalMessageId)))
      .limit(1);
    let target = byId ?? null;
    if (!target) {
      // Send timed out (status unknown) but Meta delivered it: match by text within 10 minutes.
      const [identity] = await tx
        .select({ id: contactIdentities.id })
        .from(contactIdentities)
        .where(and(eq(contactIdentities.workspaceId, ws), eq(contactIdentities.channelConnectionId, account.id), eq(contactIdentities.externalUserId, e.customerExternalId)))
        .limit(1);
      if (!identity || !e.text) return;
      const candidates = await tx
        .select({ m: messages })
        .from(messages)
        .innerJoin(conversations, and(eq(conversations.id, messages.conversationId), eq(conversations.workspaceId, ws)))
        .where(
          and(
            eq(messages.workspaceId, ws),
            eq(conversations.contactIdentityId, identity.id),
            eq(messages.direction, "outbound"),
            inArray(messages.deliveryStatus, ["unknown", "queued"]),
            isNull(messages.externalId),
            eq(messages.text, e.text),
            gte(messages.createdAt, new Date(e.timestamp.getTime() - 10 * 60_000)),
          ),
        )
        .orderBy(desc(messages.createdAt))
        .limit(1);
      target = candidates[0]?.m ?? null;
    }
    if (!target) return;
    if (target.externalId === e.externalMessageId && target.deliveryStatus !== "unknown" && target.deliveryStatus !== "queued") return;
    const next = target.deliveryStatus === "unknown" || target.deliveryStatus === "queued" || target.deliveryStatus === "failed" ? "sent" : target.deliveryStatus;
    const [updated] = await tx
      .update(messages)
      .set({ externalId: e.externalMessageId, deliveryStatus: next, errorCode: null, errorMessage: null, updatedAt: new Date() })
      .where(and(eq(messages.workspaceId, ws), eq(messages.id, target.id)))
      .returning();
    if (updated) {
      outbox.conversation(updated.conversationId, {
        type: "message.updated",
        payload: { messageId: updated.id, clientMessageId: updated.clientMessageId, deliveryStatus: updated.deliveryStatus, error: null },
      });
    }
    await outbox.flush(tx);
  });
}

/* ---------------------------------- statuses ---------------------------------- */

async function handleStatus(ctx: WorkerContext, account: ResolvedAccount, e: StatusEvent): Promise<void> {
  const ws = account.workspaceId;
  const outbox = new Outbox(ws);
  await withWorkspace(ctx.db, ws, async (tx) => {
    type Row = typeof messages.$inferSelect;
    let targets: Row[] = [];
    if (e.externalMessageIds.length > 0) {
      targets = await tx
        .select()
        .from(messages)
        .where(and(eq(messages.workspaceId, ws), eq(messages.channelConnectionId, account.id), inArray(messages.externalId, e.externalMessageIds.slice(0, 100))));
    } else if (e.watermark && e.customerExternalId) {
      const [identity] = await tx
        .select({ id: contactIdentities.id })
        .from(contactIdentities)
        .where(and(eq(contactIdentities.workspaceId, ws), eq(contactIdentities.channelConnectionId, account.id), eq(contactIdentities.externalUserId, e.customerExternalId)))
        .limit(1);
      if (!identity) return;
      const rows = await tx
        .select({ m: messages })
        .from(messages)
        .innerJoin(conversations, and(eq(conversations.id, messages.conversationId), eq(conversations.workspaceId, ws)))
        .where(
          and(
            eq(messages.workspaceId, ws),
            eq(conversations.contactIdentityId, identity.id),
            eq(messages.direction, "outbound"),
            inArray(messages.deliveryStatus, e.status === "read" ? ["sent", "delivered"] : ["sent"]),
            lte(messages.sentAt, e.watermark),
          ),
        )
        .orderBy(desc(messages.sentAt))
        .limit(100);
      targets = rows.map((r) => r.m);
    }

    for (const m of targets) {
      if (m.direction !== "outbound") continue;
      const next = nextDeliveryStatus(m.deliveryStatus, e.status);
      if (!next) continue;
      const [updated] = await tx
        .update(messages)
        .set({
          deliveryStatus: next,
          ...(next === "delivered" ? { deliveredAt: e.timestamp } : {}),
          ...(next === "read" ? { readAt: e.timestamp, deliveredAt: m.deliveredAt ?? e.timestamp } : {}),
          ...(next === "failed" && e.error ? { errorCode: e.error.code, errorMessage: e.error.message.slice(0, 500) } : {}),
          updatedAt: new Date(),
        })
        .where(and(eq(messages.workspaceId, ws), eq(messages.id, m.id)))
        .returning();
      if (updated) {
        outbox.conversation(updated.conversationId, {
          type: "message.updated",
          payload: {
            messageId: updated.id,
            clientMessageId: updated.clientMessageId,
            deliveryStatus: updated.deliveryStatus,
            error: updated.errorCode ? { code: updated.errorCode, message: updated.errorMessage ?? "" } : null,
          },
        });
      }
    }
    await outbox.flush(tx);
  });
}

/* ---------------------------------- comments ---------------------------------- */

async function handleComment(ctx: WorkerContext, account: ResolvedAccount, e: CommentEvent): Promise<void> {
  const ws = account.workspaceId;
  const action = commentAction(e.verb, e.isOwn);
  if (action === "ignore") return;

  // Is our own public reply to the parent still in flight? Then this "own" comment is ours, not an admin's.
  let ownInFlight = false;
  if (action === "own_reply" && e.parentExternalId) {
    const parent = await withWorkspace(ctx.db, ws, async (tx) => {
      const [row] = await tx
        .select({ id: comments.id })
        .from(comments)
        .where(and(eq(comments.workspaceId, ws), eq(comments.channelConnectionId, account.id), eq(comments.externalId, e.parentExternalId!)))
        .limit(1);
      return row ?? null;
    });
    if (!parent) return;
    ownInFlight = (await ctx.redis.exists(commentReplyMarker(ctx.prefix, parent.id))) === 1;
    if (ownInFlight) return;
  }

  const outbox = new Outbox(ws);
  await withWorkspace(ctx.db, ws, async (tx) => {
    await lockThread(tx, account.id, `comment:${e.parentExternalId ?? e.commentExternalId}`);
    const where = and(eq(comments.workspaceId, ws), eq(comments.channelConnectionId, account.id), eq(comments.externalId, e.commentExternalId));
    let changedId: string | null = null;

    switch (action) {
      case "upsert": {
        const [row] = await tx
          .insert(comments)
          .values({
            workspaceId: ws,
            channelConnectionId: account.id,
            channel: e.channel,
            postExternalId: e.postExternalId,
            postPermalink: e.postPermalink,
            postPreview: e.postPreview?.slice(0, 140) ?? null,
            postThumbnailUrl: e.postThumbnailUrl,
            externalId: e.commentExternalId,
            parentExternalId: e.parentExternalId,
            authorExternalId: e.authorExternalId,
            authorName: e.authorName,
            text: e.text,
            isOwn: false,
            commentedAt: e.createdAt,
          })
          .onConflictDoNothing({ target: [comments.channelConnectionId, comments.externalId] })
          .returning({ id: comments.id });
        if (!row) return; // duplicate delivery
        changedId = row.id;

        const [pb] = await tx
          .select()
          .from(playbooks)
          .where(and(eq(playbooks.workspaceId, ws), eq(playbooks.key, "comment_reply_dm")))
          .limit(1);
        const cfg = pb ? PLAYBOOK_CONFIG_SCHEMAS.comment_reply_dm.safeParse(pb.config) : null;
        if (pb?.enabled && cfg?.success && cfg.data.channels.includes(e.channel)) {
          const dedupeKey = `comment:${row.id}`;
          outbox.job(
            "playbook.run",
            { workspaceId: ws, playbookKey: "comment_reply_dm", trigger: { type: "comment", commentId: row.id }, dedupeKey },
            { jobId: jobIds.playbook(ws, dedupeKey) },
          );
        }
        break;
      }
      case "update_text": {
        const [row] = await tx.update(comments).set({ text: e.text, updatedAt: new Date() }).where(where).returning({ id: comments.id });
        changedId = row?.id ?? null;
        break;
      }
      case "hide":
      case "unhide": {
        const [row] = await tx
          .update(comments)
          .set({ isHidden: action === "hide", updatedAt: new Date() })
          .where(where)
          .returning({ id: comments.id });
        changedId = row?.id ?? null;
        break;
      }
      case "delete": {
        const deleted = await tx.delete(comments).where(where).returning({ id: comments.id });
        if (deleted.length > 0) outbox.inbox({ type: "counts.changed", payload: {} });
        break;
      }
      case "own_reply": {
        // An admin answered in Meta's UI: record it as the agent's public reply on the parent comment.
        const [row] = await tx
          .update(comments)
          .set({ publicReplyText: e.text, publicReplyBy: "agent", publicReplyExternalId: e.commentExternalId, publicRepliedAt: e.createdAt, updatedAt: new Date() })
          .where(
            and(
              eq(comments.workspaceId, ws),
              eq(comments.channelConnectionId, account.id),
              eq(comments.externalId, e.parentExternalId!),
              isNull(comments.publicRepliedAt),
            ),
          )
          .returning({ id: comments.id });
        changedId = row?.id ?? null;
        break;
      }
    }

    if (changedId) {
      const dto = await loadCommentDto(tx, ws, changedId);
      if (dto) outbox.inbox({ type: "comment.upserted", payload: dto });
    }
    await touchConnection(tx, ws, account.id, new Date());
    await outbox.flush(tx);
  });
}
