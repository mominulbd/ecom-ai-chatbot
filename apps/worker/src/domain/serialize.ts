/**
 * Row -> contract DTO mapping for realtime payloads (same shapes the API returns over REST).
 */
import type { Comment, ConversationListItem, Message, MessageContent, MessagingChannel } from "@ecom/contracts";
import {
  and,
  asc,
  channelConnections,
  comments,
  contacts,
  conversationTags,
  conversations,
  eq,
  tags,
  users,
  type messages,
  type Tx,
} from "@ecom/db";
import { windowExpiresAt } from "./window.js";

type MessageRow = typeof messages.$inferSelect;
type CommentRow = typeof comments.$inferSelect;

const iso = (d: Date) => d.toISOString();
const isoOrNull = (d: Date | null | undefined) => (d ? d.toISOString() : null);

/** Plain-text rendering of message content (previews, search, notifications). */
export function contentText(content: MessageContent): string | null {
  switch (content.type) {
    case "text":
      return content.text;
    case "media": {
      if (content.text) return content.text;
      const transcript = content.attachments.find((a) => a.transcript)?.transcript;
      return transcript ?? null;
    }
    case "products":
      return content.text ?? content.products.map((p) => p.title).join(", ");
    case "order_confirmation":
      return content.text;
    case "postback":
      return content.title;
    case "location":
      return content.label;
    case "template":
      return content.text ?? content.name;
    case "event":
      return null;
    case "unsupported":
      return content.text;
  }
}

/** Short preview for the inbox list (attachments get a neutral marker the UI can localize). */
export function previewText(content: MessageContent, max = 140): string | null {
  const text = contentText(content);
  if (text && text.trim()) return text.trim().replace(/\s+/g, " ").slice(0, max);
  if (content.type === "media") return `[${content.attachments[0]?.kind ?? "file"}]`;
  if (content.type === "products") return "[products]";
  if (content.type === "location") return "[location]";
  return null;
}

export function toMessageDto(row: MessageRow, sender: { id: string; name: string; image: string | null } | null = null): Message {
  return {
    id: row.id,
    conversationId: row.conversationId,
    direction: row.direction,
    senderType: row.senderType,
    sender,
    content: row.content,
    text: row.text,
    deliveryStatus: row.deliveryStatus,
    error: row.errorCode ? { code: row.errorCode, message: row.errorMessage ?? "" } : null,
    ai: row.aiMeta ?? null,
    clientMessageId: row.clientMessageId,
    sentAt: iso(row.sentAt),
    createdAt: iso(row.createdAt),
  };
}

/** Loads a conversation as the inbox list DTO. Returns null when missing (deleted meanwhile). */
export async function loadConversationListItem(tx: Tx, workspaceId: string, conversationId: string, now = new Date()): Promise<ConversationListItem | null> {
  const rows = await tx
    .select({
      conv: conversations,
      contact: { id: contacts.id, name: contacts.displayName, avatarUrl: contacts.avatarUrl, phone: contacts.phone },
      channelName: channelConnections.name,
      assignee: { id: users.id, name: users.name, image: users.image },
    })
    .from(conversations)
    .innerJoin(contacts, and(eq(contacts.id, conversations.contactId), eq(contacts.workspaceId, workspaceId)))
    .innerJoin(channelConnections, and(eq(channelConnections.id, conversations.channelConnectionId), eq(channelConnections.workspaceId, workspaceId)))
    .leftJoin(users, eq(users.id, conversations.assigneeUserId))
    .where(and(eq(conversations.workspaceId, workspaceId), eq(conversations.id, conversationId)))
    .limit(1);
  const r = rows[0];
  if (!r) return null;

  const tagRows = await tx
    .select({ id: tags.id, name: tags.name, color: tags.color, createdAt: tags.createdAt })
    .from(conversationTags)
    .innerJoin(tags, and(eq(tags.id, conversationTags.tagId), eq(tags.workspaceId, workspaceId)))
    .where(and(eq(conversationTags.workspaceId, workspaceId), eq(conversationTags.conversationId, conversationId)))
    .orderBy(asc(tags.name));

  const c = r.conv;
  const expiresAt = windowExpiresAt(c.lastCustomerMessageAt);
  return {
    id: c.id,
    channel: c.channel as MessagingChannel,
    channelConnectionId: c.channelConnectionId,
    channelName: r.channelName,
    contact: r.contact,
    status: c.status,
    aiMode: c.aiMode,
    handoffReason: c.handoffReason,
    assignee: r.assignee && r.assignee.id ? { id: r.assignee.id, name: r.assignee.name, image: r.assignee.image } : null,
    tags: tagRows.map((t) => ({ id: t.id, name: t.name, color: t.color, createdAt: iso(t.createdAt) })),
    lastMessagePreview: c.lastMessagePreview,
    lastMessageDirection: c.lastMessageDirection,
    lastMessageAt: isoOrNull(c.lastMessageAt),
    unreadCount: c.unreadCount,
    window: {
      lastCustomerMessageAt: isoOrNull(c.lastCustomerMessageAt),
      expiresAt: isoOrNull(expiresAt),
      isOpen: expiresAt !== null && expiresAt.getTime() > now.getTime(),
    },
  };
}

export function toCommentDto(row: CommentRow, channelName: string): Comment {
  return {
    id: row.id,
    channel: row.channel === "instagram" ? "instagram" : "fb_comments",
    channelConnectionId: row.channelConnectionId,
    channelName,
    post: {
      externalId: row.postExternalId,
      permalink: row.postPermalink,
      preview: row.postPreview,
      thumbnailUrl: row.postThumbnailUrl,
    },
    externalId: row.externalId,
    parentExternalId: row.parentExternalId,
    author: { externalId: row.authorExternalId, name: row.authorName, contactId: row.contactId },
    text: row.text,
    intent: row.intent ?? null,
    isHidden: row.isHidden,
    publicReply:
      row.publicReplyText && row.publicRepliedAt
        ? { text: row.publicReplyText, by: row.publicReplyBy ?? "ai", at: iso(row.publicRepliedAt), externalId: row.publicReplyExternalId }
        : null,
    privateReply:
      row.privateReplyText && row.privateRepliedAt
        ? { text: row.privateReplyText, by: row.privateReplyBy ?? "ai", at: iso(row.privateRepliedAt), conversationId: row.privateReplyConversationId }
        : null,
    error: row.error,
    commentedAt: iso(row.commentedAt),
  };
}

export async function loadCommentDto(tx: Tx, workspaceId: string, commentId: string): Promise<Comment | null> {
  const rows = await tx
    .select({ comment: comments, channelName: channelConnections.name })
    .from(comments)
    .innerJoin(channelConnections, and(eq(channelConnections.id, comments.channelConnectionId), eq(channelConnections.workspaceId, workspaceId)))
    .where(and(eq(comments.workspaceId, workspaceId), eq(comments.id, commentId)))
    .limit(1);
  const r = rows[0];
  return r ? toCommentDto(r.comment, r.channelName) : null;
}
