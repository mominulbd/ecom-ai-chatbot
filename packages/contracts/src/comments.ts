import { z } from "zod";
import { Id, IsoDateTime, PageQuery, page } from "./common.js";

export const CommentChannel = z.enum(["fb_comments", "instagram"]);
export type CommentChannel = z.infer<typeof CommentChannel>;

export const CommentIntent = z.enum(["price_query", "order_intent", "product_question", "complaint", "praise", "spam", "other"]);
export type CommentIntent = z.infer<typeof CommentIntent>;

export const Comment = z.object({
  id: Id,
  channel: CommentChannel,
  channelConnectionId: Id,
  channelName: z.string(),
  post: z.object({
    externalId: z.string(),
    permalink: z.string().nullable(),
    /** First ~140 chars of the post caption. */
    preview: z.string().nullable(),
    thumbnailUrl: z.string().nullable(),
  }),
  externalId: z.string(),
  parentExternalId: z.string().nullable(),
  author: z.object({ externalId: z.string(), name: z.string(), contactId: Id.nullable() }),
  text: z.string(),
  intent: CommentIntent.nullable(),
  isHidden: z.boolean(),
  publicReply: z
    .object({ text: z.string(), by: z.enum(["ai", "agent"]), at: IsoDateTime, externalId: z.string().nullable() })
    .nullable(),
  privateReply: z
    .object({ text: z.string(), by: z.enum(["ai", "agent"]), at: IsoDateTime, conversationId: Id.nullable() })
    .nullable(),
  error: z.string().nullable(),
  commentedAt: IsoDateTime,
});
export type Comment = z.infer<typeof Comment>;

export const CommentStatusFilter = z.enum(["all", "unreplied", "replied", "hidden", "failed"]);

/** GET /comments */
export const CommentListQuery = PageQuery.extend({
  status: CommentStatusFilter.default("all"),
  channel: CommentChannel.optional(),
  channelConnectionId: Id.optional(),
  postExternalId: z.string().optional(),
  q: z.string().trim().max(100).optional(),
});
export type CommentListQuery = z.infer<typeof CommentListQuery>;
export const CommentPage = page(Comment);
export type CommentPage = z.infer<typeof CommentPage>;

export const CommentParams = z.object({ commentId: Id });

/** POST /comments/:commentId/reply — public reply on the post. */
export const CommentReplyBody = z.object({ text: z.string().trim().min(1).max(2000) });
export type CommentReplyBody = z.infer<typeof CommentReplyBody>;

/** POST /comments/:commentId/private-reply — one DM per comment (Meta rule), opens a conversation. */
export const CommentPrivateReplyBody = z.object({ text: z.string().trim().min(1).max(2000) });
export type CommentPrivateReplyBody = z.infer<typeof CommentPrivateReplyBody>;

/** POST /comments/:commentId/hide */
export const CommentHideBody = z.object({ hidden: z.boolean() });
export type CommentHideBody = z.infer<typeof CommentHideBody>;

/** POST /comments/:commentId/suggest — AI draft for public + private reply (not sent). */
export const CommentSuggestResponse = z.object({ publicReply: z.string(), privateReply: z.string().nullable() });
export type CommentSuggestResponse = z.infer<typeof CommentSuggestResponse>;

/** GET /comments/posts — one row per post that has customer comments, newest activity first. */
export const CommentPostsQuery = z.object({
  channel: CommentChannel.optional(),
  channelConnectionId: Id.optional(),
  q: z.string().trim().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(100),
});
export type CommentPostsQuery = z.infer<typeof CommentPostsQuery>;
export const CommentPostSummary = z.object({
  externalId: z.string(),
  channel: CommentChannel,
  channelConnectionId: Id,
  channelName: z.string(),
  permalink: z.string().nullable(),
  preview: z.string().nullable(),
  thumbnailUrl: z.string().nullable(),
  totalComments: z.number().int(),
  unrepliedComments: z.number().int(),
  lastCommentAt: IsoDateTime,
});
export type CommentPostSummary = z.infer<typeof CommentPostSummary>;
export const CommentPostsResponse = z.object({ items: z.array(CommentPostSummary) });
export type CommentPostsResponse = z.infer<typeof CommentPostsResponse>;
