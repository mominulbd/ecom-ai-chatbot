/**
 * outbound.send: deliver one already-persisted outbound message (research/10 §6.5).
 *
 *  queued --CAS--> unknown (in flight) --> sent | failed
 *                                     \--> unknown (timeout: never retried blindly; echoes/statuses reconcile)
 *                                     \--> queued (throttled / transient: retried with backoff)
 *
 * Policy (24h window, HUMAN_AGENT tag) is checked right before the send. Rate limits are per channel connection
 * (token bucket) plus a pause after provider throttling. Throttle delays don't consume attempts.
 */
import { DelayedError, UnrecoverableError, type Job } from "bullmq";
import { OutboundSendJob, type MessageContent } from "@ecom/contracts";
import { and, comments, contactIdentities, conversations, eq, mediaAssets, messages, sql, withWorkspace, inArray } from "@ecom/db";
import type { WorkerContext } from "../context.js";
import { revertCommentHidden, sendPrivateReply, sendPublicReply, setCommentHidden } from "../domain/comment-replies.js";
import { ChannelUnavailableError, loadConnection, toChannelConn } from "../domain/connections.js";
import { markChannelNeedsReauth } from "../domain/notify.js";
import { loadConversationListItem } from "../domain/serialize.js";
import { incrementUsage, USAGE_METRICS } from "../domain/usage.js";
import { evaluateWindow } from "../domain/window.js";
import { jitter, SEND_BUCKETS } from "../lib/rate-limit.js";
import { Outbox } from "../lib/realtime.js";
import { ChannelSendError } from "../ports/channels.js";

/** Throttle re-delays allowed before a message is failed (protects against an endless loop on a dead page). */
const MAX_SEND_ATTEMPTS = 25;

type FailCode = "CHANNEL_WINDOW_CLOSED" | "CHANNEL_NEEDS_REAUTH" | "CHANNEL_API_ERROR" | "AI_PAUSED" | "RATE_LIMITED" | string;

export function createOutboundProcessor(ctx: WorkerContext) {
  return async function processOutbound(job: Job, token?: string): Promise<{ status: string }> {
    const data = OutboundSendJob.parse(job.data);
    const ws = data.workspaceId;

    if (data.kind === "comment_hide") {
      if (!data.commentId || data.hidden === undefined) throw new UnrecoverableError("commentId and hidden required for comment_hide");
      const commentId = data.commentId;
      const hidden = data.hidden;
      const finalAttempt = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
      try {
        const outcome = await setCommentHidden(ctx, ws, commentId, hidden, { force: true });
        if (outcome === "failed") await revertCommentHidden(ctx, ws, commentId, hidden);
        return { status: outcome };
      } catch (err) {
        if (finalAttempt) await revertCommentHidden(ctx, ws, commentId, hidden);
        throw err;
      }
    }
    if (data.kind !== "dm" && data.kind !== "whatsapp_template") {
      if (!data.commentId) throw new UnrecoverableError("commentId required for comment replies");
      return { status: await sendCommentReplyFromJob(ctx, job, token, ws, data.commentId, data.kind) };
    }
    if (!data.messageId) throw new UnrecoverableError(`messageId required for kind ${data.kind}`);
    const messageId = data.messageId;

    // 1. Load + policy.
    const prep = await withWorkspace(ctx.db, ws, async (tx) => {
      const [msg] = await tx.select().from(messages).where(and(eq(messages.workspaceId, ws), eq(messages.id, messageId))).limit(1);
      if (!msg) return { skip: "missing" as const };
      if (msg.deliveryStatus !== "queued") return { skip: msg.deliveryStatus };
      const [conv] = await tx.select().from(conversations).where(and(eq(conversations.workspaceId, ws), eq(conversations.id, msg.conversationId))).limit(1);
      if (!conv) return { skip: "no_conversation" as const };
      const [identity] = await tx
        .select({ externalUserId: contactIdentities.externalUserId })
        .from(contactIdentities)
        .where(and(eq(contactIdentities.workspaceId, ws), eq(contactIdentities.id, conv.contactIdentityId)))
        .limit(1);
      const conn = await loadConnection(tx, ws, msg.channelConnectionId);
      return { msg, conv, identity: identity ?? null, conn };
    });
    if ("skip" in prep) return { status: `skipped:${prep.skip}` };
    const { msg, conv, identity, conn: connRow } = prep;

    if (!identity) return { status: await fail(ctx, ws, msg.id, "CHANNEL_API_ERROR", "contact identity missing") };
    if (!connRow || connRow.disconnectedAt) return { status: await fail(ctx, ws, msg.id, "CHANNEL_NEEDS_REAUTH", "channel disconnected") };
    if (connRow.status === "needs_reauth") return { status: await fail(ctx, ws, msg.id, "CHANNEL_NEEDS_REAUTH", "channel needs re-authorization") };
    // The handoff notice ("a team member will reply") is written in the same transaction that switches the thread to
    // human mode, so it must still go out; any other AI message after a takeover must not.
    const isHandoffNotice =
      conv.aiPausedReason === "handoff" && conv.handoffAt !== null && msg.createdAt.getTime() <= conv.handoffAt.getTime() + 5_000;
    if (msg.senderType === "ai" && conv.aiMode !== "ai" && !isHandoffNotice) {
      // A human took over between generation and send: the AI must not talk over them.
      return { status: await fail(ctx, ws, msg.id, "AI_PAUSED", "AI paused before send") };
    }

    // Approved WhatsApp templates (agent "Send template") may go out regardless of the 24h window.
    const isTemplate = msg.content.type === "template";
    const decision = evaluateWindow({
      channel: conv.channel,
      kind: "dm",
      senderType: msg.senderType,
      lastCustomerMessageAt: conv.lastCustomerMessageAt,
      template: isTemplate,
    });
    if (!decision.allowed) return { status: await fail(ctx, ws, msg.id, "CHANNEL_WINDOW_CLOSED", decision.reason) };

    // 2. Rate limit (per connection). Delays don't consume an attempt.
    const bucket = `conn:${connRow.id}`;
    const paused = await ctx.limiter.pausedFor(bucket);
    const wait = paused > 0 ? paused : await ctx.limiter.take(bucket, SEND_BUCKETS[connRow.type]);
    if (wait > 0) {
      if (msg.sendAttempts >= MAX_SEND_ATTEMPTS) return { status: await fail(ctx, ws, msg.id, "RATE_LIMITED", "send budget exhausted") };
      await job.moveToDelayed(Date.now() + jitter(wait), token);
      throw new DelayedError();
    }

    // 3. Claim (compare-and-set queued -> unknown). Losing the race means another worker owns the send.
    const claimed = await withWorkspace(ctx.db, ws, (tx) =>
      tx
        .update(messages)
        .set({ deliveryStatus: "unknown", sendAttempts: sql`${messages.sendAttempts} + 1`, updatedAt: new Date() })
        .where(and(eq(messages.workspaceId, ws), eq(messages.id, msg.id), eq(messages.deliveryStatus, "queued")))
        .returning({ id: messages.id }),
    );
    if (claimed.length === 0) return { status: "skipped:claimed" };

    // 4. Send.
    let externalId: string;
    try {
      const conn = toChannelConn(connRow, ctx.keyRing);
      const mediaUrls = await signedMediaUrls(ctx, ws, msg.content);
      const res = await ctx.channels.send(conn, { recipientExternalId: identity.externalUserId, content: msg.content, tag: decision.tag, mediaUrls });
      externalId = res.externalId;
    } catch (err) {
      return { status: await onSendError(ctx, job, token, ws, msg.id, connRow.id, err) };
    }

    // 5. Success.
    const outbox = new Outbox(ws);
    await withWorkspace(ctx.db, ws, async (tx) => {
      const [updated] = await tx
        .update(messages)
        .set({ deliveryStatus: "sent", externalId, errorCode: null, errorMessage: null, updatedAt: new Date() })
        .where(and(eq(messages.workspaceId, ws), eq(messages.id, msg.id), inArray(messages.deliveryStatus, ["unknown", "queued"])))
        .returning();
      if (updated) {
        outbox.conversation(updated.conversationId, {
          type: "message.updated",
          payload: { messageId: updated.id, clientMessageId: updated.clientMessageId, deliveryStatus: "sent", error: null },
        });
        await incrementUsage(tx, ws, USAGE_METRICS.messagesOut);
      }
      await outbox.flush(tx);
    });
    return { status: "sent" };
  };
}

async function sendCommentReplyFromJob(
  ctx: WorkerContext,
  job: Job,
  token: string | undefined,
  ws: string,
  commentId: string,
  kind: "comment_public_reply" | "comment_private_reply",
): Promise<string> {
  const [c] = await withWorkspace(ctx.db, ws, (tx) => tx.select().from(comments).where(and(eq(comments.workspaceId, ws), eq(comments.id, commentId))).limit(1));
  if (!c) return "skipped:missing";
  if (kind === "comment_public_reply") {
    if (!c.publicReplyText) return "skipped:no_text";
    return sendPublicReply(ctx, job, token, ws, commentId, c.publicReplyText, c.publicReplyBy ?? "agent");
  }
  if (!c.privateReplyText) return "skipped:no_text";
  if (c.privateRepliedAt) return "skipped:already_sent";
  return sendPrivateReply(ctx, job, token, ws, commentId, c.privateReplyText, c.privateReplyBy ?? "agent", "app");
}

/** Signed GET urls for rehosted attachments (and template header media) so Meta can fetch them. */
async function signedMediaUrls(ctx: WorkerContext, ws: string, content: MessageContent): Promise<Record<string, string>> {
  const ids =
    content.type === "media"
      ? content.attachments.map((a) => a.mediaAssetId).filter((id): id is string => !!id)
      : content.type === "template" && content.headerMediaAssetId
        ? [content.headerMediaAssetId]
        : [];
  if (ids.length === 0) return {};
  const rows = await withWorkspace(ctx.db, ws, (tx) =>
    tx
      .select({ id: mediaAssets.id, bucket: mediaAssets.bucket, key: mediaAssets.storageKey, status: mediaAssets.status })
      .from(mediaAssets)
      .where(and(eq(mediaAssets.workspaceId, ws), inArray(mediaAssets.id, ids))),
  );
  const out: Record<string, string> = {};
  for (const r of rows) {
    if (r.status !== "ready") continue;
    out[r.id] = await ctx.storage.signedGetUrl(r.key, 3_600, r.bucket);
  }
  return out;
}

async function onSendError(ctx: WorkerContext, job: Job, token: string | undefined, ws: string, messageId: string, connectionId: string, err: unknown): Promise<string> {
  const attempts = job.opts.attempts ?? 1;
  const finalAttempt = job.attemptsMade + 1 >= attempts;

  if (err instanceof ChannelUnavailableError) {
    return fail(ctx, ws, messageId, "CHANNEL_NEEDS_REAUTH", err.message, ["unknown"]);
  }
  if (!(err instanceof ChannelSendError)) {
    // Our own bug or infrastructure failure before/around the call: put it back and let BullMQ retry.
    if (finalAttempt) return fail(ctx, ws, messageId, "CHANNEL_API_ERROR", (err as Error).message, ["unknown"]);
    await requeue(ctx, ws, messageId);
    throw err;
  }

  switch (err.kind) {
    case "throttled": {
      await ctx.limiter.pause(`conn:${connectionId}`, err.retryAfterMs ?? 60_000);
      await requeue(ctx, ws, messageId);
      await job.moveToDelayed(Date.now() + jitter(err.retryAfterMs ?? 60_000), token);
      throw new DelayedError();
    }
    case "transient": {
      if (finalAttempt) return fail(ctx, ws, messageId, err.code, err.message, ["unknown"]);
      await requeue(ctx, ws, messageId);
      throw err;
    }
    case "ambiguous": {
      // Outcome unknown: keep `unknown`, surface it, and let echoes / status webhooks reconcile.
      const outbox = new Outbox(ws);
      await withWorkspace(ctx.db, ws, async (tx) => {
        const [m] = await tx
          .update(messages)
          .set({ errorCode: err.code, errorMessage: err.message.slice(0, 500), updatedAt: new Date() })
          .where(and(eq(messages.workspaceId, ws), eq(messages.id, messageId), eq(messages.deliveryStatus, "unknown")))
          .returning();
        if (m) {
          outbox.conversation(m.conversationId, {
            type: "message.updated",
            payload: { messageId: m.id, clientMessageId: m.clientMessageId, deliveryStatus: "unknown", error: { code: err.code, message: err.message } },
          });
        }
        await outbox.flush(tx);
      });
      return "unknown";
    }
    case "auth": {
      const status = await fail(ctx, ws, messageId, "CHANNEL_NEEDS_REAUTH", err.message, ["unknown"]);
      const outbox = new Outbox(ws);
      await withWorkspace(ctx.db, ws, async (tx) => {
        await markChannelNeedsReauth(tx, outbox, ws, connectionId, err.message);
        await outbox.flush(tx);
      });
      return status;
    }
    case "policy":
      return fail(ctx, ws, messageId, "CHANNEL_WINDOW_CLOSED", err.message, ["unknown"]);
    case "invalid":
      return fail(ctx, ws, messageId, err.code || "CHANNEL_API_ERROR", err.message, ["unknown"]);
  }
}

async function requeue(ctx: WorkerContext, ws: string, messageId: string): Promise<void> {
  await withWorkspace(ctx.db, ws, (tx) =>
    tx
      .update(messages)
      .set({ deliveryStatus: "queued", updatedAt: new Date() })
      .where(and(eq(messages.workspaceId, ws), eq(messages.id, messageId), eq(messages.deliveryStatus, "unknown"))),
  );
}

/** Marks the message failed (only from the given states) and publishes the change. */
async function fail(ctx: WorkerContext, ws: string, messageId: string, code: FailCode, message: string, from: Array<"queued" | "unknown"> = ["queued"]): Promise<string> {
  const outbox = new Outbox(ws);
  await withWorkspace(ctx.db, ws, async (tx) => {
    const [m] = await tx
      .update(messages)
      .set({ deliveryStatus: "failed", errorCode: code, errorMessage: message.slice(0, 500), updatedAt: new Date() })
      .where(and(eq(messages.workspaceId, ws), eq(messages.id, messageId), inArray(messages.deliveryStatus, from)))
      .returning();
    if (m) {
      outbox.conversation(m.conversationId, {
        type: "message.updated",
        payload: { messageId: m.id, clientMessageId: m.clientMessageId, deliveryStatus: "failed", error: { code, message: message.slice(0, 500) } },
      });
      const item = await loadConversationListItem(tx, ws, m.conversationId);
      if (item) outbox.inbox({ type: "conversation.upserted", payload: item });
    }
    await outbox.flush(tx);
  });
  ctx.log.info({ messageId, code, reason: message }, "outbound message failed");
  return `failed:${code}`;
}
