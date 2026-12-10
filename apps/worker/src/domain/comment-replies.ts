/**
 * Public and private replies to FB/IG comments. Used by playbook.run and by outbound.send (kinds
 * comment_public_reply / comment_private_reply). At-most-once per comment:
 *  - public reply: comments.public_reply_external_id + an in-flight Redis marker
 *  - private reply: Meta allows exactly one per comment, so an in-flight marker is set before the call and kept on an
 *    ambiguous outcome (never re-sent blindly); comments.private_replied_at is the durable record.
 */
import { DelayedError, type Job } from "bullmq";
import {
  and,
  channelConnections,
  comments,
  contactIdentities,
  contacts,
  conversations,
  eq,
  isNull,
  messages,
  ne,
  withWorkspace,
} from "@ecom/db";
import type { WorkerContext } from "../context.js";
import { Outbox } from "../lib/realtime.js";
import { jitter, SEND_BUCKETS } from "../lib/rate-limit.js";
import { ChannelSendError } from "../ports/channels.js";
import { loadConnection, toChannelConn } from "./connections.js";
import { markChannelNeedsReauth } from "./notify.js";
import { loadCommentDto, loadConversationListItem, toMessageDto } from "./serialize.js";
import { incrementUsage, USAGE_METRICS } from "./usage.js";
import { evaluateWindow } from "./window.js";

export type ReplyOutcome = "sent" | "skipped" | "failed" | "unknown";

/** Redis marker set while our own public comment reply is in flight (so its webhook isn't mistaken for an admin reply). */
export const commentReplyMarker = (prefix: string, commentId: string) => `${prefix}:w:cr:pub:${commentId}`;
const privateMarker = (prefix: string, commentId: string) => `${prefix}:w:cr:prv:${commentId}`;

async function waitForBudget(ctx: WorkerContext, job: Job, token: string | undefined, bucket: string, spec: (typeof SEND_BUCKETS)[keyof typeof SEND_BUCKETS]): Promise<void> {
  const paused = await ctx.limiter.pausedFor(bucket);
  const wait = paused > 0 ? paused : await ctx.limiter.take(bucket, spec);
  if (wait > 0) {
    await job.moveToDelayed(Date.now() + jitter(wait), token);
    throw new DelayedError();
  }
}

async function recordError(ctx: WorkerContext, ws: string, commentId: string, error: string): Promise<void> {
  const outbox = new Outbox(ws);
  await withWorkspace(ctx.db, ws, async (tx) => {
    await tx.update(comments).set({ error: error.slice(0, 500), updatedAt: new Date() }).where(and(eq(comments.workspaceId, ws), eq(comments.id, commentId)));
    const dto = await loadCommentDto(tx, ws, commentId);
    if (dto) outbox.inbox({ type: "comment.upserted", payload: dto });
    await outbox.flush(tx);
  });
}

async function handleSendError(ctx: WorkerContext, ws: string, connectionId: string, commentId: string, err: unknown): Promise<ReplyOutcome> {
  if (err instanceof ChannelSendError) {
    if (err.kind === "throttled" && err.retryAfterMs) await ctx.limiter.pause(`conn:${connectionId}`, err.retryAfterMs);
    if (err.kind === "auth") {
      const outbox = new Outbox(ws);
      await withWorkspace(ctx.db, ws, async (tx) => {
        await markChannelNeedsReauth(tx, outbox, ws, connectionId, err.message);
        await outbox.flush(tx);
      });
    }
    await recordError(ctx, ws, commentId, `${err.code}: ${err.message}`);
    if (err.retryable) throw err;
    return err.kind === "ambiguous" ? "unknown" : "failed";
  }
  throw err;
}

/** Posts `text` as a public reply under the comment. */
export async function sendPublicReply(
  ctx: WorkerContext,
  job: Job,
  token: string | undefined,
  ws: string,
  commentId: string,
  text: string,
  by: "ai" | "agent",
): Promise<ReplyOutcome> {
  const loaded = await withWorkspace(ctx.db, ws, async (tx) => {
    const [c] = await tx.select().from(comments).where(and(eq(comments.workspaceId, ws), eq(comments.id, commentId))).limit(1);
    if (!c) return null;
    const conn = await loadConnection(tx, ws, c.channelConnectionId);
    return { c, conn };
  });
  if (!loaded || !loaded.conn) return "skipped";
  const { c, conn: connRow } = loaded;
  if (c.publicReplyExternalId) return "skipped";
  if (connRow.status !== "active" || connRow.disconnectedAt) {
    await recordError(ctx, ws, commentId, `channel_${connRow.status}`);
    return "failed";
  }
  const decision = evaluateWindow({ channel: c.channel, kind: "comment_public_reply", senderType: by, lastCustomerMessageAt: null });
  if (!decision.allowed) {
    await recordError(ctx, ws, commentId, decision.reason);
    return "failed";
  }

  await waitForBudget(ctx, job, token, `comment:${connRow.id}`, SEND_BUCKETS.comment_reply);

  const marker = commentReplyMarker(ctx.prefix, commentId);
  const acquired = await ctx.redis.set(marker, "1", "EX", 120, "NX");
  if (acquired !== "OK") return "skipped";

  let externalId: string;
  try {
    const conn = toChannelConn(connRow, ctx.keyRing);
    externalId = (await ctx.channels.replyToComment(conn, c.externalId, text)).externalId;
  } catch (err) {
    await ctx.redis.del(marker);
    return handleSendError(ctx, ws, connRow.id, commentId, err);
  }
  // Keep the marker until it expires: the page's own "add" webhook for this reply must not look like an admin reply.

  const outbox = new Outbox(ws);
  await withWorkspace(ctx.db, ws, async (tx) => {
    await tx
      .update(comments)
      .set({ publicReplyText: text, publicReplyBy: by, publicReplyExternalId: externalId, publicRepliedAt: new Date(), error: null, updatedAt: new Date() })
      .where(and(eq(comments.workspaceId, ws), eq(comments.id, commentId)));
    const dto = await loadCommentDto(tx, ws, commentId);
    if (dto) outbox.inbox({ type: "comment.upserted", payload: dto });
    await outbox.flush(tx);
  });
  return "sent";
}

/**
 * Sends the one allowed private reply (DM) to a commenter. When Meta returns the recipient id and the workspace has
 * the messaging connection for that account, the DM is recorded in a conversation so the follow-up lands in the inbox.
 */
export async function sendPrivateReply(
  ctx: WorkerContext,
  job: Job,
  token: string | undefined,
  ws: string,
  commentId: string,
  text: string,
  by: "ai" | "agent",
  origin: "playbook" | "app",
): Promise<ReplyOutcome> {
  const loaded = await withWorkspace(ctx.db, ws, async (tx) => {
    const [c] = await tx.select().from(comments).where(and(eq(comments.workspaceId, ws), eq(comments.id, commentId))).limit(1);
    if (!c) return null;
    const conn = await loadConnection(tx, ws, c.channelConnectionId);
    return { c, conn };
  });
  if (!loaded || !loaded.conn) return "skipped";
  const { c, conn: connRow } = loaded;
  if (connRow.status !== "active" || connRow.disconnectedAt) {
    await recordError(ctx, ws, commentId, `channel_${connRow.status}`);
    return "failed";
  }
  const decision = evaluateWindow({
    channel: c.channel,
    kind: "comment_private_reply",
    senderType: by,
    lastCustomerMessageAt: null,
    commentedAt: c.commentedAt,
    privateReplyAlreadySent: c.privateRepliedAt !== null,
  });
  if (!decision.allowed) {
    if (decision.reason === "private_reply_already_sent") return "skipped";
    await recordError(ctx, ws, commentId, decision.reason);
    return "failed";
  }

  await waitForBudget(ctx, job, token, `private:${connRow.id}`, SEND_BUCKETS.private_reply);

  const marker = privateMarker(ctx.prefix, commentId);
  const acquired = await ctx.redis.set(marker, "1", "EX", 7 * 86_400, "NX");
  if (acquired !== "OK") return "skipped";

  let result: { externalId: string; recipientExternalId: string | null };
  try {
    const conn = toChannelConn(connRow, ctx.keyRing);
    result = await ctx.channels.sendPrivateReply(conn, c.externalId, text);
  } catch (err) {
    // Ambiguous outcomes keep the marker: a second DM would break Meta's one-reply rule.
    if (!(err instanceof ChannelSendError && err.kind === "ambiguous")) await ctx.redis.del(marker);
    return handleSendError(ctx, ws, connRow.id, commentId, err);
  }

  const outbox = new Outbox(ws);
  await withWorkspace(ctx.db, ws, async (tx) => {
    let conversationId: string | null = null;
    let contactId: string | null = c.contactId;

    if (result.recipientExternalId) {
      // Messages for FB comments go through the Page's Messenger connection; IG uses the same account.
      const dmType = c.channel === "fb_comments" ? "messenger" : "instagram";
      const [dmConn] = await tx
        .select()
        .from(channelConnections)
        .where(
          and(
            eq(channelConnections.workspaceId, ws),
            eq(channelConnections.type, dmType),
            eq(channelConnections.externalId, connRow.externalId),
            isNull(channelConnections.disconnectedAt),
          ),
        )
        .limit(1);
      if (dmConn) {
        const recipient = result.recipientExternalId;
        let [identity] = await tx
          .select({ id: contactIdentities.id, contactId: contactIdentities.contactId })
          .from(contactIdentities)
          .where(and(eq(contactIdentities.workspaceId, ws), eq(contactIdentities.channelConnectionId, dmConn.id), eq(contactIdentities.externalUserId, recipient)))
          .limit(1);
        if (!identity) {
          const [contact] = await tx.insert(contacts).values({ workspaceId: ws, displayName: c.authorName }).returning({ id: contacts.id });
          if (!contact) throw new Error("contact insert failed");
          const [created] = await tx
            .insert(contactIdentities)
            .values({ workspaceId: ws, contactId: contact.id, channelConnectionId: dmConn.id, channelType: dmType, externalUserId: recipient })
            .returning({ id: contactIdentities.id, contactId: contactIdentities.contactId });
          identity = created;
        }
        if (identity) {
          contactId = identity.contactId;
          let [conv] = await tx
            .select()
            .from(conversations)
            .where(and(eq(conversations.workspaceId, ws), eq(conversations.contactIdentityId, identity.id), ne(conversations.status, "closed")))
            .limit(1);
          if (!conv) {
            [conv] = await tx
              .insert(conversations)
              .values({ workspaceId: ws, contactId: identity.contactId, contactIdentityId: identity.id, channelConnectionId: dmConn.id, channel: dmType, status: "open", aiMode: "ai" })
              .returning();
          }
          if (conv) {
            conversationId = conv.id;
            const now = new Date();
            const [msg] = await tx
              .insert(messages)
              .values({
                workspaceId: ws,
                conversationId: conv.id,
                channelConnectionId: dmConn.id,
                direction: "outbound",
                senderType: by,
                origin,
                content: { type: "text", text },
                text,
                externalId: result.externalId,
                deliveryStatus: "sent",
                idempotencyKey: `comment-private:${commentId}`,
                sentAt: now,
              })
              .onConflictDoNothing()
              .returning();
            await tx
              .update(conversations)
              .set({ lastMessageAt: now, lastMessagePreview: text.slice(0, 140), lastMessageDirection: "outbound", updatedAt: now })
              .where(and(eq(conversations.workspaceId, ws), eq(conversations.id, conv.id)));
            if (msg) {
              outbox.conversation(conv.id, { type: "message.created", payload: toMessageDto(msg) });
              await incrementUsage(tx, ws, USAGE_METRICS.messagesOut, 1, now);
            }
            const item = await loadConversationListItem(tx, ws, conv.id);
            if (item) outbox.inbox({ type: "conversation.upserted", payload: item });
          }
        }
      }
    }

    await tx
      .update(comments)
      .set({
        privateReplyText: text,
        privateReplyBy: by,
        privateRepliedAt: new Date(),
        privateReplyConversationId: conversationId,
        contactId,
        error: null,
        updatedAt: new Date(),
      })
      .where(and(eq(comments.workspaceId, ws), eq(comments.id, commentId)));
    const dto = await loadCommentDto(tx, ws, commentId);
    if (dto) outbox.inbox({ type: "comment.upserted", payload: dto });
    await outbox.flush(tx);
  });
  return "sent";
}

/** Hides / unhides a comment on the platform and mirrors it locally. */
export async function setCommentHidden(
  ctx: WorkerContext,
  ws: string,
  commentId: string,
  hidden: boolean,
  opts: { force?: boolean } = {},
): Promise<ReplyOutcome> {
  const loaded = await withWorkspace(ctx.db, ws, async (tx) => {
    const [c] = await tx.select().from(comments).where(and(eq(comments.workspaceId, ws), eq(comments.id, commentId))).limit(1);
    if (!c) return null;
    return { c, conn: await loadConnection(tx, ws, c.channelConnectionId) };
  });
  if (!loaded?.conn) return "skipped";
  // `force`: the API already stored the intended is_hidden optimistically (outbound.send kind "comment_hide").
  if (!opts.force && loaded.c.isHidden === hidden) return "skipped";
  if (loaded.conn.status !== "active" || loaded.conn.disconnectedAt) {
    await recordError(ctx, ws, commentId, `channel_${loaded.conn.status}`);
    return "failed";
  }
  try {
    await ctx.channels.hideComment(toChannelConn(loaded.conn, ctx.keyRing), loaded.c.externalId, hidden);
  } catch (err) {
    return handleSendError(ctx, ws, loaded.conn.id, commentId, err);
  }
  const outbox = new Outbox(ws);
  await withWorkspace(ctx.db, ws, async (tx) => {
    await tx.update(comments).set({ isHidden: hidden, updatedAt: new Date() }).where(and(eq(comments.workspaceId, ws), eq(comments.id, commentId)));
    const dto = await loadCommentDto(tx, ws, commentId);
    if (dto) outbox.inbox({ type: "comment.upserted", payload: dto });
    await outbox.flush(tx);
  });
  return "sent";
}

/** Undo an optimistic hide/unhide after the platform call failed for good. */
export async function revertCommentHidden(ctx: WorkerContext, ws: string, commentId: string, intended: boolean): Promise<void> {
  const outbox = new Outbox(ws);
  await withWorkspace(ctx.db, ws, async (tx) => {
    await tx
      .update(comments)
      .set({ isHidden: !intended, updatedAt: new Date() })
      .where(and(eq(comments.workspaceId, ws), eq(comments.id, commentId), eq(comments.isHidden, intended)));
    const dto = await loadCommentDto(tx, ws, commentId);
    if (dto) outbox.inbox({ type: "comment.upserted", payload: dto });
    await outbox.flush(tx);
  });
}
