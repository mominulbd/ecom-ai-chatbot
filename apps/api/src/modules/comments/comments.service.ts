import { Inject, Injectable } from "@nestjs/common";
import type { SQL } from "drizzle-orm";
import type { Comment, CommentChannel, CommentListQuery, CommentPage, CommentPostsQuery, CommentPostsResponse, CommentSuggestResponse } from "@ecom/contracts";
import type { AiEngine } from "@ecom/ai";
import { AI_ENGINE } from "../test-lab/ai-engine.provider.js";
import { and, channelConnections, comments, desc, eq, ilike, isNotNull, isNull, or, sql, type Tx } from "@ecom/db";
import { AppError, type Logger } from "@ecom/shared";
import { APP_LOGGER } from "../../config/config.module.js";
import { QueueService } from "../../queue/queue.module.js";
import { TenantContext } from "../../tenancy/tenant-context.js";
import { writeRealtimeOutbox } from "../../realtime/outbox.js";
import { parseOrThrow } from "../../common/zod.js";
import { writeAudit } from "../inbox/lib/audit.js";
import { iso } from "../inbox/lib/conversations.repo.js";
import { decodeCursor, keysetBefore, toPage } from "../inbox/lib/cursor.js";
import { searchPatterns } from "../inbox/lib/search.js";
import { evaluatePrivateReply } from "../inbox/lib/window-policy.js";
import { OutboundSendJob } from "@ecom/contracts";

/** Agent actions share the agent priority lane on outbound.send. */
const AGENT_PRIORITY = 1;

const commentColumns = {
  id: comments.id,
  channel: comments.channel,
  channelConnectionId: comments.channelConnectionId,
  channelName: channelConnections.name,
  postExternalId: comments.postExternalId,
  postPermalink: comments.postPermalink,
  postPreview: comments.postPreview,
  postThumbnailUrl: comments.postThumbnailUrl,
  externalId: comments.externalId,
  parentExternalId: comments.parentExternalId,
  authorExternalId: comments.authorExternalId,
  authorName: comments.authorName,
  contactId: comments.contactId,
  text: comments.text,
  intent: comments.intent,
  isHidden: comments.isHidden,
  isOwn: comments.isOwn,
  publicReplyText: comments.publicReplyText,
  publicReplyBy: comments.publicReplyBy,
  publicReplyExternalId: comments.publicReplyExternalId,
  publicRepliedAt: comments.publicRepliedAt,
  privateReplyText: comments.privateReplyText,
  privateReplyBy: comments.privateReplyBy,
  privateRepliedAt: comments.privateRepliedAt,
  privateReplyConversationId: comments.privateReplyConversationId,
  error: comments.error,
  commentedAt: comments.commentedAt,
  updatedAt: comments.updatedAt,
  channelStatus: channelConnections.status,
  channelDisconnectedAt: channelConnections.disconnectedAt,
  sortKey: sql<string>`${comments.commentedAt}::text`,
};

type CommentRow = {
  id: string;
  channel: string;
  channelConnectionId: string;
  channelName: string;
  postExternalId: string;
  postPermalink: string | null;
  postPreview: string | null;
  postThumbnailUrl: string | null;
  externalId: string;
  parentExternalId: string | null;
  authorExternalId: string;
  authorName: string;
  contactId: string | null;
  text: string;
  intent: Comment["intent"];
  isHidden: boolean;
  isOwn: boolean;
  publicReplyText: string | null;
  publicReplyBy: "ai" | "agent" | null;
  publicReplyExternalId: string | null;
  publicRepliedAt: Date | null;
  privateReplyText: string | null;
  privateReplyBy: "ai" | "agent" | null;
  privateRepliedAt: Date | null;
  privateReplyConversationId: string | null;
  error: string | null;
  commentedAt: Date;
  updatedAt: Date;
  channelStatus: string;
  channelDisconnectedAt: Date | null;
  sortKey: string;
};

export function toComment(r: CommentRow): Comment {
  return {
    id: r.id,
    channel: r.channel as CommentChannel,
    channelConnectionId: r.channelConnectionId,
    channelName: r.channelName,
    post: { externalId: r.postExternalId, permalink: r.postPermalink, preview: r.postPreview, thumbnailUrl: r.postThumbnailUrl },
    externalId: r.externalId,
    parentExternalId: r.parentExternalId,
    author: { externalId: r.authorExternalId, name: r.authorName, contactId: r.contactId },
    text: r.text,
    intent: r.intent ?? null,
    isHidden: r.isHidden,
    publicReply:
      r.publicReplyText !== null
        ? { text: r.publicReplyText, by: r.publicReplyBy ?? "agent", at: iso(r.publicRepliedAt ?? r.updatedAt), externalId: r.publicReplyExternalId }
        : null,
    privateReply:
      r.privateReplyText !== null
        ? {
            text: r.privateReplyText,
            by: r.privateReplyBy ?? "agent",
            at: iso(r.privateRepliedAt ?? r.updatedAt),
            conversationId: r.privateReplyConversationId,
          }
        : null,
    error: r.error,
    commentedAt: r.commentedAt.toISOString(),
  };
}

/**
 * FB Page / IG comments: list by post with filters, public reply, private reply (DM opener, one per comment within
 * 7 days), hide/unhide. Actions persist the intended state on the comments row and enqueue outbound.send; the
 * worker performs the Graph call and writes back external ids / errors (and creates the DM conversation for
 * private replies once Meta returns the recipient).
 */
@Injectable()
export class CommentsService {
  constructor(
    private readonly tenant: TenantContext,
    private readonly queues: QueueService,
    @Inject(APP_LOGGER) private readonly log: Logger,
    @Inject(AI_ENGINE) private readonly ai: AiEngine,
  ) {}

  /** AI drafts for the agent (public reply + private DM opener). Nothing is sent or saved. */
  async suggest(commentId: string): Promise<CommentSuggestResponse> {
    const ws = this.tenant.workspaceId;
    const exists = await this.tenant.run(async (tx) => (await this.load(tx, commentId)) !== null);
    if (!exists) throw AppError.notFound("Comment", commentId);
    try {
      const r = await this.ai.suggestCommentReply({ workspaceId: ws, commentId, mode: "suggest" });
      return { publicReply: r.publicReply, privateReply: r.privateReply };
    } catch (err) {
      this.log.warn({ err: (err as Error).message, commentId }, "comment suggestion failed");
      throw new AppError("AI_UNAVAILABLE", "The AI could not suggest a reply right now", { cause: err });
    }
  }

  /** Post rail: posts with customer comments, aggregated per post (newest activity first). */
  async posts(q: CommentPostsQuery): Promise<CommentPostsResponse> {
    const ws = this.tenant.workspaceId;
    const where: SQL[] = [eq(comments.workspaceId, ws), eq(comments.isOwn, false)];
    if (q.channel) where.push(eq(comments.channel, q.channel));
    if (q.channelConnectionId) where.push(eq(comments.channelConnectionId, q.channelConnectionId));
    const search = searchPatterns(q.q);
    if (search) where.push(or(ilike(comments.text, search.text), ilike(comments.authorName, search.text), ilike(comments.postPreview, search.text))!);
    const unreplied = sql<number>`count(*) filter (where ${comments.publicReplyText} is null and ${comments.privateReplyText} is null and not ${comments.isHidden})::int`;
    const lastAt = sql<Date>`max(${comments.commentedAt})`;
    const rows = await this.tenant.run((tx) =>
      tx
        .select({
          externalId: comments.postExternalId,
          channel: comments.channel,
          channelConnectionId: comments.channelConnectionId,
          channelName: sql<string>`max(${channelConnections.name})`,
          permalink: sql<string | null>`max(${comments.postPermalink})`,
          preview: sql<string | null>`max(${comments.postPreview})`,
          thumbnailUrl: sql<string | null>`max(${comments.postThumbnailUrl})`,
          totalComments: sql<number>`count(*)::int`,
          unrepliedComments: unreplied,
          lastCommentAt: lastAt,
        })
        .from(comments)
        .innerJoin(channelConnections, eq(channelConnections.id, comments.channelConnectionId))
        .where(and(...where))
        .groupBy(comments.postExternalId, comments.channel, comments.channelConnectionId)
        .orderBy(desc(lastAt))
        .limit(q.limit),
    );
    return {
      items: rows.map((r) => ({
        ...r,
        channel: r.channel as CommentChannel,
        totalComments: Number(r.totalComments),
        unrepliedComments: Number(r.unrepliedComments),
        lastCommentAt: new Date(r.lastCommentAt).toISOString(),
      })),
    };
  }

  async list(q: CommentListQuery): Promise<CommentPage> {
    const ws = this.tenant.workspaceId;
    const where: SQL[] = [eq(comments.workspaceId, ws), eq(comments.isOwn, false)];
    switch (q.status) {
      case "unreplied":
        where.push(isNull(comments.publicReplyText), isNull(comments.privateReplyText), eq(comments.isHidden, false));
        break;
      case "replied":
        where.push(or(isNotNull(comments.publicReplyText), isNotNull(comments.privateReplyText))!);
        break;
      case "hidden":
        where.push(eq(comments.isHidden, true));
        break;
      case "failed":
        where.push(isNotNull(comments.error));
        break;
      case "all":
        break;
    }
    if (q.channel) where.push(eq(comments.channel, q.channel));
    if (q.channelConnectionId) where.push(eq(comments.channelConnectionId, q.channelConnectionId));
    if (q.postExternalId) where.push(eq(comments.postExternalId, q.postExternalId));
    const search = searchPatterns(q.q);
    if (search) where.push(or(ilike(comments.text, search.text), ilike(comments.authorName, search.text))!);
    const pos = decodeCursor(q.cursor);
    if (pos) where.push(keysetBefore(comments.commentedAt, comments.id, pos));

    const rows = await this.tenant.run((tx) => this.select(tx, and(...where)!, q.limit + 1));
    return toPage(rows, q.limit, toComment);
  }

  /** Public reply under the comment on the post. */
  async reply(commentId: string, text: string): Promise<Comment> {
    const ws = this.tenant.workspaceId;
    const result = await this.tenant.run(async (tx) => {
      const c = await this.lockActionable(tx, commentId);
      if (c.publicReplyExternalId) throw new AppError("CONFLICT", "This comment already has a public reply", { details: { reason: "already_replied" } });
      if (c.publicReplyText !== null && !c.error) {
        throw new AppError("CONFLICT", "A public reply is already being sent", { details: { reason: "reply_in_progress" } });
      }
      await tx
        .update(comments)
        .set({ publicReplyText: text, publicReplyBy: "agent", publicRepliedAt: new Date(), publicReplyExternalId: null, error: null, updatedAt: new Date() })
        .where(and(eq(comments.workspaceId, ws), eq(comments.id, commentId)));
      return this.emit(tx, commentId);
    });
    return this.enqueue(result, { kind: "comment_public_reply" });
  }

  /** Private reply (DM opener). Meta allows exactly one per comment, within 7 days. */
  async privateReply(commentId: string, text: string): Promise<Comment> {
    const ws = this.tenant.workspaceId;
    const result = await this.tenant.run(async (tx) => {
      const c = await this.lockActionable(tx, commentId);
      const alreadySent = c.privateReplyText !== null && !c.error;
      const decision = evaluatePrivateReply(c.commentedAt, alreadySent);
      if (!decision.allowed) {
        if (decision.reason === "already_sent") {
          throw new AppError("CONFLICT", "Only one private reply can be sent per comment", { details: { reason: "private_reply_already_sent" } });
        }
        throw new AppError("CHANNEL_WINDOW_CLOSED", "Private replies are only possible within 7 days of the comment", {
          details: { reason: "private_reply_expired", requiredAction: "wait_for_customer", expiredAt: decision.expiresAt },
        });
      }
      await tx
        .update(comments)
        .set({ privateReplyText: text, privateReplyBy: "agent", privateRepliedAt: new Date(), error: null, updatedAt: new Date() })
        .where(and(eq(comments.workspaceId, ws), eq(comments.id, commentId)));
      return this.emit(tx, commentId);
    });
    return this.enqueue(result, { kind: "comment_private_reply" });
  }

  /** Hide / unhide on the platform. Optimistic: the worker reverts is_hidden and sets error on failure. */
  async setHidden(commentId: string, hidden: boolean): Promise<Comment> {
    const ws = this.tenant.workspaceId;
    const ctx = this.tenant.request;
    let changed = false;
    const result = await this.tenant.run(async (tx) => {
      const c = await this.lockActionable(tx, commentId);
      if (c.isHidden === hidden && !c.error) return toComment(c);
      changed = true;
      await tx
        .update(comments)
        .set({ isHidden: hidden, error: null, updatedAt: new Date() })
        .where(and(eq(comments.workspaceId, ws), eq(comments.id, commentId)));
      await writeAudit(tx, ws, ctx, {
        action: hidden ? "comment.hidden" : "comment.unhidden",
        targetType: "comment",
        targetId: commentId,
        diff: { isHidden: [c.isHidden, hidden] },
      });
      return this.emit(tx, commentId);
    });
    if (!changed) return result;
    return this.enqueue(result, { kind: "comment_hide", hidden });
  }

  /* -------------------------------- helpers -------------------------------- */

  private select(tx: Tx, where: SQL, limit: number): Promise<CommentRow[]> {
    return tx
      .select(commentColumns)
      .from(comments)
      .innerJoin(channelConnections, eq(channelConnections.id, comments.channelConnectionId))
      .where(where)
      .orderBy(desc(comments.commentedAt), desc(comments.id))
      .limit(limit) as Promise<CommentRow[]>;
  }

  private async load(tx: Tx, commentId: string): Promise<CommentRow | null> {
    const [row] = await this.select(tx, and(eq(comments.workspaceId, this.tenant.workspaceId), eq(comments.id, commentId))!, 1);
    return row ?? null;
  }

  /** Locks the comment and checks it can be acted on (customer comment, channel connected). */
  private async lockActionable(tx: Tx, commentId: string): Promise<CommentRow> {
    await tx
      .select({ id: comments.id })
      .from(comments)
      .where(and(eq(comments.workspaceId, this.tenant.workspaceId), eq(comments.id, commentId)))
      .for("update");
    const c = await this.load(tx, commentId);
    if (!c) throw AppError.notFound("Comment", commentId);
    if (c.isOwn) throw AppError.badRequest("This comment was written by the page itself");
    if (c.channelStatus === "disconnected" || c.channelDisconnectedAt) {
      throw new AppError("PRECONDITION_FAILED", "The channel of this comment is disconnected", {
        details: { reason: "channel_disconnected", channelConnectionId: c.channelConnectionId },
      });
    }
    if (c.channelStatus === "needs_reauth") {
      throw new AppError("CHANNEL_NEEDS_REAUTH", "The channel must be reconnected first", { details: { channelConnectionId: c.channelConnectionId } });
    }
    return c;
  }

  /** Emits comment.upserted (outbox) and returns the DTO. */
  private async emit(tx: Tx, commentId: string): Promise<Comment> {
    const row = await this.load(tx, commentId);
    if (!row) throw AppError.notFound("Comment", commentId);
    const dto = toComment(row);
    await writeRealtimeOutbox(tx, this.tenant.workspaceId, [{ to: "inbox", event: { type: "comment.upserted", payload: dto } }]);
    return dto;
  }

  private async enqueue(comment: Comment, job: { kind: Exclude<OutboundSendJob["kind"], "dm">; hidden?: boolean }): Promise<Comment> {
    const ws = this.tenant.workspaceId;
    const payload = parseOrThrow(
      OutboundSendJob,
      {
        workspaceId: ws,
        messageId: null,
        conversationId: null,
        channelConnectionId: comment.channelConnectionId,
        priority: AGENT_PRIORITY,
        kind: job.kind,
        commentId: comment.id,
        ...(job.hidden !== undefined ? { hidden: job.hidden } : {}),
      },
      "job outbound.send",
    );
    try {
      await this.queues.queue("outbound.send").add("outbound.send", payload, {
        jobId: `cmt-${comment.id}-${job.kind}-${Date.now()}`,
        priority: AGENT_PRIORITY,
      });
      return comment;
    } catch (err) {
      this.log.error({ err, commentId: comment.id, kind: job.kind }, "outbound.send enqueue failed");
      return this.tenant.run(async (tx) => {
        await tx
          .update(comments)
          .set({ error: "enqueue_failed", updatedAt: new Date() })
          .where(and(eq(comments.workspaceId, ws), eq(comments.id, comment.id)));
        return this.emit(tx, comment.id);
      });
    }
  }
}
