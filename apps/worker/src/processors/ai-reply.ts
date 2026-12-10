/**
 * ai.reply: one AI turn for a conversation (research/09 §4.1).
 * Debounced per conversation by the producer (aiReplyJobOptions): bursts merge into one turn, and a turn never runs
 * in parallel with another for the same conversation. The effective trigger is the latest customer message.
 */
import type { Job } from "bullmq";
import { AiReplyJob, type MessageContent, type MessagingChannel } from "@ecom/contracts";
import {
  aiSettings,
  and,
  contactIdentities,
  contacts,
  conversations,
  desc,
  eq,
  messages,
  withWorkspace,
  workspaces,
} from "@ecom/db";
import type { WorkerContext } from "../context.js";
import { loadConnection, toChannelConn, type ConnectionRow } from "../domain/connections.js";
import { notifyMembers } from "../domain/notify.js";
import { orderQuickReplies, persistOrderDraft } from "../domain/orders.js";
import { loadConversationListItem, toMessageDto } from "../domain/serialize.js";
import { incrementUsage, USAGE_METRICS } from "../domain/usage.js";
import { isWindowOpen } from "../domain/window.js";
import { jobIds } from "../lib/queues.js";
import { Outbox } from "../lib/realtime.js";
import type { AgentTurnResult } from "../ports/ai.js";

/** Outbound priority lanes (CONVENTIONS §8): agent 1, AI 2, playbook 3. */
export const AI_PRIORITY = 2;

export function createAiReplyProcessor(ctx: WorkerContext) {
  return async function processAiReply(job: Job): Promise<{ status: string }> {
    const data = AiReplyJob.parse(job.data);
    const ws = data.workspaceId;

    // 1. Eligibility.
    const pre = await withWorkspace(ctx.db, ws, async (tx) => {
      const [conv] = await tx.select().from(conversations).where(and(eq(conversations.workspaceId, ws), eq(conversations.id, data.conversationId))).limit(1);
      if (!conv) return { skip: "missing" };
      if (conv.status === "closed") return { skip: "closed" };
      if (conv.aiMode !== "ai") return { skip: "human_mode" };
      if (!isWindowOpen(conv.lastCustomerMessageAt)) return { skip: "window_closed" };
      const [wsRow] = await tx.select({ status: workspaces.status }).from(workspaces).where(eq(workspaces.id, ws)).limit(1);
      if (wsRow?.status !== "active") return { skip: "workspace_inactive" };
      const [settings] = await tx.select().from(aiSettings).where(eq(aiSettings.workspaceId, ws)).limit(1);
      if (!settings?.enabled) return { skip: "ai_disabled" };
      if (settings.channels?.[conv.channel] === false) return { skip: "channel_ai_disabled" };
      const conn = await loadConnection(tx, ws, conv.channelConnectionId);
      if (!conn || conn.disconnectedAt || conn.status !== "active" || !conn.aiEnabled) return { skip: "channel_unavailable" };

      // Latest customer message is the effective trigger; skip if a human already answered it.
      const recent = await tx
        .select({ id: messages.id, direction: messages.direction, senderType: messages.senderType, sentAt: messages.sentAt })
        .from(messages)
        .where(and(eq(messages.workspaceId, ws), eq(messages.conversationId, conv.id)))
        .orderBy(desc(messages.sentAt))
        .limit(30);
      const lastInbound = recent.find((m) => m.direction === "inbound" && m.senderType === "customer");
      if (!lastInbound) return { skip: "no_customer_message" };
      const answeredByHuman = recent.some((m) => m.senderType === "agent" && m.sentAt.getTime() > lastInbound.sentAt.getTime());
      if (answeredByHuman) return { skip: "answered_by_human" };
      const [already] = await tx
        .select({ id: messages.id })
        .from(messages)
        .where(and(eq(messages.workspaceId, ws), eq(messages.idempotencyKey, `ai:${lastInbound.id}`)))
        .limit(1);
      if (already) return { skip: "already_replied" };
      const [priorAi] = await tx
        .select({ id: messages.id })
        .from(messages)
        .where(and(eq(messages.workspaceId, ws), eq(messages.conversationId, conv.id), eq(messages.senderType, "ai")))
        .limit(1);
      const [contact] = await tx.select({ name: contacts.displayName }).from(contacts).where(and(eq(contacts.workspaceId, ws), eq(contacts.id, conv.contactId))).limit(1);
      const [identityRow] = await tx
        .select({ externalUserId: contactIdentities.externalUserId })
        .from(contactIdentities)
        .where(and(eq(contactIdentities.workspaceId, ws), eq(contactIdentities.id, conv.contactIdentityId)))
        .limit(1);
      return {
        conv,
        conn,
        triggerId: lastInbound.id,
        firstAiTurn: !priorAi,
        contactName: contact?.name ?? "",
        recipient: identityRow?.externalUserId ?? null,
      };
    });
    if ("skip" in pre) {
      ctx.log.debug({ conversationId: data.conversationId, reason: pre.skip }, "ai turn skipped");
      return { status: `skipped:${pre.skip}` };
    }

    const { conv, conn, triggerId, firstAiTurn, contactName, recipient } = pre;
    await setTyping(ctx, conv.id, conn, recipient, true);

    let result: AgentTurnResult;
    try {
      result = await ctx.ai.runAgentTurn({
        workspaceId: ws,
        conversationId: conv.id,
        channel: conv.channel as MessagingChannel,
        triggerMessageId: triggerId,
        firstAiTurn,
        signal: AbortSignal.timeout(ctx.env.AI_REQUEST_TIMEOUT_MS * 3),
      });
    } catch (err) {
      const attempts = job.opts.attempts ?? 1;
      const final = job.attemptsMade + 1 >= attempts;
      ctx.log.warn({ conversationId: conv.id, err: (err as Error).message, final }, "ai turn failed");
      if (!final) {
        await setTyping(ctx, conv.id, conn, recipient, false);
        throw err;
      }
      // Out of retries: hand the conversation to a human rather than leaving the customer unanswered.
      result = {
        status: "handoff",
        skipReason: null,
        reply: null,
        handoff: { reason: "ai_unavailable", summary: "", suggestedReply: null },
        orderDraft: null,
        meta: { model: "none", confidence: null, toolCalls: [], sources: [], verifier: null, latencyMs: null },
      };
    }

    if (result.status === "skipped") {
      await setTyping(ctx, conv.id, conn, recipient, false);
      return { status: `skipped:${result.skipReason ?? "engine"}` };
    }

    try {
      return { status: await persistTurn(ctx, ws, conv.id, triggerId, contactName, result) };
    } catch (err) {
      if (err instanceof DuplicateReply) return { status: "skipped:already_replied" };
      throw err;
    } finally {
      await setTyping(ctx, conv.id, conn, recipient, false);
    }
  };
}

async function setTyping(ctx: WorkerContext, conversationId: string, conn: ConnectionRow, recipient: string | null, on: boolean): Promise<void> {
  await ctx.realtime.publishConversation(conversationId, { type: "ai.typing", payload: { conversationId, typing: on } });
  if (!recipient) return;
  try {
    await ctx.channels.sendTyping(toChannelConn(conn, ctx.keyRing), recipient, on);
  } catch (err) {
    ctx.log.debug({ err: (err as Error).message }, "typing indicator failed");
  }
}

function replyContent(reply: NonNullable<AgentTurnResult["reply"]>): MessageContent {
  if (reply.products.length > 0) return { type: "products", text: reply.text || null, products: reply.products.slice(0, 10) };
  return reply.quickReplies.length > 0 ? { type: "text", text: reply.text, quickReplies: reply.quickReplies.slice(0, 13) } : { type: "text", text: reply.text };
}

class DuplicateReply extends Error {}

async function persistTurn(ctx: WorkerContext, ws: string, conversationId: string, triggerId: string, contactName: string, result: AgentTurnResult): Promise<string> {
  const outbox = new Outbox(ws);
  const status = await withWorkspace(ctx.db, ws, async (tx) => {
    // Re-check under a row lock: an agent may have taken over while the model was thinking.
    const [conv] = await tx
      .select()
      .from(conversations)
      .where(and(eq(conversations.workspaceId, ws), eq(conversations.id, conversationId)))
      .for("update")
      .limit(1);
    if (!conv) return "skipped:missing";
    if (conv.aiMode !== "ai") return "skipped:human_mode";

    const now = new Date();
    let outcome = "no_reply";

    if (result.reply && result.reply.text.trim().length + result.reply.products.length > 0) {
      // A complete order draft becomes a draft order with Confirm / Cancel buttons.
      let draftOrder: { orderId: string; number: number; totalMinor: number } | null = null;
      if (result.orderDraft && !result.orderDraft.requiresHumanApproval) {
        draftOrder = await persistOrderDraft(tx, ws, { conversationId, contactId: conv.contactId, channel: conv.channel as MessagingChannel, draft: result.orderDraft });
      } else if (result.orderDraft?.requiresHumanApproval) {
        // Large order: keep the draft for a human to confirm from the dashboard (no customer buttons).
        await persistOrderDraft(tx, ws, { conversationId, contactId: conv.contactId, channel: conv.channel as MessagingChannel, draft: result.orderDraft });
      }
      let content = replyContent(result.reply);
      if (draftOrder && content.type === "text") {
        const [wsRow] = await tx.select({ locale: workspaces.defaultLocale }).from(workspaces).where(eq(workspaces.id, ws)).limit(1);
        content = { type: "text", text: content.text, quickReplies: orderQuickReplies(draftOrder.orderId, wsRow?.locale === "en" ? "en" : "bn") };
        outbox.inbox({ type: "order.upserted", payload: { orderId: draftOrder.orderId, number: draftOrder.number, status: "draft", totalMinor: draftOrder.totalMinor } });
      }
      const [msg] = await tx
        .insert(messages)
        .values({
          workspaceId: ws,
          conversationId,
          channelConnectionId: conv.channelConnectionId,
          direction: "outbound",
          senderType: "ai",
          origin: "app",
          content,
          text: result.reply.text,
          deliveryStatus: "queued",
          idempotencyKey: `ai:${triggerId}`,
          aiMeta: result.meta,
          sentAt: now,
        })
        .onConflictDoNothing()
        .returning();
      // Another turn already answered this trigger: roll back (incl. any draft change) and stop quietly.
      if (!msg) throw new DuplicateReply();
      outcome = "replied";
      outbox.conversation(conversationId, { type: "message.created", payload: toMessageDto(msg) });
      outbox.job(
        "outbound.send",
        { workspaceId: ws, messageId: msg.id, conversationId, channelConnectionId: conv.channelConnectionId, priority: AI_PRIORITY, kind: "dm" },
        { jobId: jobIds.outbound(msg.id), priority: AI_PRIORITY },
      );
      await tx
        .update(conversations)
        .set({ lastMessageAt: now, lastMessagePreview: result.reply.text.slice(0, 140), lastMessageDirection: "outbound", updatedAt: now })
        .where(and(eq(conversations.workspaceId, ws), eq(conversations.id, conversationId)));
      await incrementUsage(tx, ws, USAGE_METRICS.aiReplies, 1, now);
    }

    if (result.handoff) {
      outcome = outcome === "replied" ? "replied_and_handed_off" : "handed_off";
      await tx
        .update(conversations)
        .set({
          aiMode: "human",
          aiPausedReason: "handoff",
          handoffReason: result.handoff.reason.slice(0, 200),
          handoffSummary: result.handoff.summary.slice(0, 4000) || null,
          handoffAt: now,
          status: "open",
          updatedAt: now,
        })
        .where(and(eq(conversations.workspaceId, ws), eq(conversations.id, conversationId)));
      const [sys] = await tx
        .insert(messages)
        .values({
          workspaceId: ws,
          conversationId,
          channelConnectionId: conv.channelConnectionId,
          direction: "outbound",
          senderType: "system",
          origin: "system",
          content: { type: "event", event: "ai_handoff", params: { reason: result.handoff.reason.slice(0, 200) } },
          text: null,
          deliveryStatus: "sent",
          sentAt: new Date(now.getTime() + 1),
        })
        .returning();
      if (sys) outbox.conversation(conversationId, { type: "message.created", payload: toMessageDto(sys) });
      outbox.conversation(conversationId, {
        type: "conversation.state",
        payload: { conversationId, status: "open", aiMode: "human", assigneeId: conv.assigneeUserId, handoffReason: result.handoff.reason },
      });
      outbox.inbox({ type: "handoff.requested", payload: { conversationId, reason: result.handoff.reason, contactName } });
      await notifyMembers(tx, outbox, ws, {
        kind: "handoff",
        titleKey: "notifications.handoff",
        params: { contactName, reason: result.handoff.reason },
        href: `/inbox/${conversationId}`,
        assigneeUserId: conv.assigneeUserId,
      });
    }

    const item = await loadConversationListItem(tx, ws, conversationId);
    if (item) outbox.inbox({ type: "conversation.upserted", payload: item });
    await outbox.flush(tx);
    return outcome;
  });
  return status;
}
