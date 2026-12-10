import type { ChannelCredentials, CommentReplyResult, SendResult } from "./types.js";
import { BaseAdapter, invalid } from "./base.js";
import { CHANNEL_TEXT_LIMITS, splitText } from "../format.js";
import { MetaApiError } from "../errors.js";

/**
 * Facebook Page comments (Page feed) with the Page access token.
 *   Public reply:  POST /{comment-id}/comments {message}
 *   Private reply: POST /{page-id}/messages {recipient: {comment_id}, message}   (one per comment, <= 7 days)
 *   Hide/unhide:   POST /{comment-id} {is_hidden}
 */
export class FacebookCommentsAdapter extends BaseAdapter {
  readonly type = "fb_comments" as const;
  readonly capabilities = { messaging: false, comments: true, typing: false, markSeen: false, quickReplies: false, profile: false };
  readonly textLimit = CHANNEL_TEXT_LIMITS.fb_comments;

  override async replyToComment(cred: ChannelCredentials, commentId: string, text: string): Promise<CommentReplyResult> {
    const message = splitText(text, this.textLimit)[0];
    if (!message) invalid("Reply text is empty");
    const r = await this.graph.post<{ id?: string }>(`/${commentId}/comments`, { token: cred.accessToken, json: { message } });
    if (!r.id) throw new MetaApiError({ kind: "unknown", message: "Facebook did not return a comment id" });
    return { externalId: r.id };
  }

  override async privateReply(cred: ChannelCredentials, commentId: string, text: string): Promise<SendResult> {
    const message = splitText(text, CHANNEL_TEXT_LIMITS.messenger)[0];
    if (!message) invalid("Private reply text is empty");
    const r = await this.graph.post<{ recipient_id?: string; message_id?: string }>(`/${cred.externalId}/messages`, {
      token: cred.accessToken,
      json: { recipient: { comment_id: commentId }, message: { text: message } },
    });
    return { externalMessageIds: r.message_id ? [r.message_id] : [], recipientId: r.recipient_id ?? null };
  }

  override async hideComment(cred: ChannelCredentials, commentId: string, hidden: boolean): Promise<void> {
    await this.graph.post(`/${commentId}`, { token: cred.accessToken, json: { is_hidden: hidden } });
  }

  /** Post details for comment context (preview text, permalink, image). */
  async fetchPost(cred: ChannelCredentials, postId: string): Promise<{ message: string | null; permalink: string | null; pictureUrl: string | null }> {
    const p = await this.graph.get<{ message?: string; permalink_url?: string; full_picture?: string }>(`/${postId}`, {
      token: cred.accessToken,
      query: { fields: "message,permalink_url,full_picture" },
    });
    return { message: p.message ?? null, permalink: p.permalink_url ?? null, pictureUrl: p.full_picture ?? null };
  }

  /** Comment details (can_reply_privately, is_hidden...). */
  async fetchComment(
    cred: ChannelCredentials,
    commentId: string,
  ): Promise<{ message: string | null; canReplyPrivately: boolean | null; isHidden: boolean | null; fromId: string | null; fromName: string | null }> {
    const c = await this.graph.get<{ message?: string; can_reply_privately?: boolean; is_hidden?: boolean; from?: { id?: string; name?: string } }>(
      `/${commentId}`,
      { token: cred.accessToken, query: { fields: "message,can_reply_privately,is_hidden,from" } },
    );
    return {
      message: c.message ?? null,
      canReplyPrivately: c.can_reply_privately ?? null,
      isHidden: c.is_hidden ?? null,
      fromId: c.from?.id ?? null,
      fromName: c.from?.name ?? null,
    };
  }
}
