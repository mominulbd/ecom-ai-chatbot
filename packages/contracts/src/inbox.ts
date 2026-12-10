import { z } from "zod";
import {
  AiMode,
  ConversationStatus,
  DeliveryStatus,
  HexColor,
  Id,
  IsoDateTime,
  MessageDirection,
  MessagingChannel,
  PageQuery,
  QueryBool,
  SenderType,
  page,
} from "./common.js";
import { AiMessageMeta, MessageContent } from "./messages.js";

/* ---------------------------------- Tags ---------------------------------- */

export const Tag = z.object({ id: Id, name: z.string(), color: HexColor, createdAt: IsoDateTime });
export type Tag = z.infer<typeof Tag>;
export const TagsResponse = z.object({ items: z.array(Tag) });
export type TagsResponse = z.infer<typeof TagsResponse>;
export const CreateTagBody = z.object({ name: z.string().trim().min(1).max(40), color: HexColor.default("#4F46E5") });
export type CreateTagBody = z.infer<typeof CreateTagBody>;
export const UpdateTagBody = CreateTagBody.partial();
export type UpdateTagBody = z.infer<typeof UpdateTagBody>;
export const TagParams = z.object({ tagId: Id });

/* ------------------------------ Conversations ------------------------------ */

export const UserRef = z.object({ id: Id, name: z.string(), image: z.string().nullable() });
export type UserRef = z.infer<typeof UserRef>;

export const ContactRef = z.object({
  id: Id,
  name: z.string(),
  avatarUrl: z.string().nullable(),
  phone: z.string().nullable(),
});
export type ContactRef = z.infer<typeof ContactRef>;

/** 24h customer-service window (Messenger/IG/WA). */
export const MessagingWindow = z.object({
  /** null when the customer never wrote (e.g. comment-only contact). */
  lastCustomerMessageAt: IsoDateTime.nullable(),
  expiresAt: IsoDateTime.nullable(),
  isOpen: z.boolean(),
});
export type MessagingWindow = z.infer<typeof MessagingWindow>;

export const ConversationListItem = z.object({
  id: Id,
  channel: MessagingChannel,
  channelConnectionId: Id,
  channelName: z.string(),
  contact: ContactRef,
  status: ConversationStatus,
  aiMode: AiMode,
  /** Why the AI handed off (when aiMode = human due to handoff). */
  handoffReason: z.string().nullable(),
  assignee: UserRef.nullable(),
  tags: z.array(Tag),
  lastMessagePreview: z.string().nullable(),
  lastMessageDirection: MessageDirection.nullable(),
  lastMessageAt: IsoDateTime.nullable(),
  unreadCount: z.number().int(),
  window: MessagingWindow,
});
export type ConversationListItem = z.infer<typeof ConversationListItem>;

export const ConversationFilter = z.enum(["all", "mine", "unassigned", "ai", "human", "waiting"]);
export type ConversationFilter = z.infer<typeof ConversationFilter>;

/** GET /conversations */
export const ConversationListQuery = PageQuery.extend({
  status: ConversationStatus.optional(),
  filter: ConversationFilter.default("all"),
  channel: MessagingChannel.optional(),
  channelConnectionId: Id.optional(),
  assigneeId: Id.optional(),
  aiMode: AiMode.optional(),
  tagId: Id.optional(),
  unread: QueryBool.optional(),
  /** Searches contact name / phone / last message preview. */
  q: z.string().trim().max(100).optional(),
});
export type ConversationListQuery = z.infer<typeof ConversationListQuery>;
export const ConversationPage = page(ConversationListItem);
export type ConversationPage = z.infer<typeof ConversationPage>;

/** GET /conversations/counts — badges for inbox filters and the sidebar. */
export const ConversationCounts = z.object({
  open: z.number().int(),
  pending: z.number().int(),
  closed: z.number().int(),
  mine: z.number().int(),
  unassigned: z.number().int(),
  waitingOnHuman: z.number().int(),
  unread: z.number().int(),
});
export type ConversationCounts = z.infer<typeof ConversationCounts>;

export const ConversationParams = z.object({ conversationId: Id });

export const ConversationDetail = ConversationListItem.extend({
  handoffSummary: z.string().nullable(),
  aiPausedReason: z.enum(["takeover", "handoff", "echo", "channel_disabled", "workspace_disabled"]).nullable(),
  contactDetail: z.object({
    id: Id,
    name: z.string(),
    avatarUrl: z.string().nullable(),
    phone: z.string().nullable(),
    email: z.string().nullable(),
    address: z.string().nullable(),
    district: z.string().nullable(),
    externalUsername: z.string().nullable(),
    ordersCount: z.number().int(),
    totalSpentMinor: z.number().int(),
    firstSeenAt: IsoDateTime,
  }),
  createdAt: IsoDateTime,
  closedAt: IsoDateTime.nullable(),
});
export type ConversationDetail = z.infer<typeof ConversationDetail>;

/* --------------------------------- Messages -------------------------------- */

export const Message = z.object({
  id: Id,
  conversationId: Id,
  direction: MessageDirection,
  senderType: SenderType,
  sender: UserRef.nullable(),
  content: MessageContent,
  /** Plain-text rendering (search, previews, notifications). */
  text: z.string().nullable(),
  deliveryStatus: DeliveryStatus,
  error: z.object({ code: z.string(), message: z.string() }).nullable(),
  ai: AiMessageMeta.nullable(),
  clientMessageId: z.string().nullable(),
  /** Provider timestamp; ordering key for display. */
  sentAt: IsoDateTime,
  createdAt: IsoDateTime,
});
export type Message = z.infer<typeof Message>;

/** GET /conversations/:conversationId/messages — newest first, keyset on sentAt. */
export const MessageListQuery = PageQuery.extend({ limit: z.coerce.number().int().min(1).max(100).default(50) });
export type MessageListQuery = z.infer<typeof MessageListQuery>;
export const MessagePage = page(Message);
export type MessagePage = z.infer<typeof MessagePage>;

/** POST /conversations/:conversationId/messages — agent reply. Takes over from AI automatically. */
export const SendMessageBody = z
  .object({
    /** Client-generated UUID; idempotency key for retries and optimistic UI. */
    clientMessageId: z.uuid(),
    text: z.string().trim().max(4000).optional(),
    attachmentMediaIds: z.array(Id).max(10).optional(),
    quickReplies: z.array(z.object({ title: z.string().max(20), payload: z.string().max(1000) })).max(13).optional(),
  })
  .refine((b) => (b.text && b.text.length > 0) || (b.attachmentMediaIds && b.attachmentMediaIds.length > 0), {
    message: "text_or_attachment_required",
  });
export type SendMessageBody = z.infer<typeof SendMessageBody>;

export const MessageParams = z.object({ conversationId: Id, messageId: Id });

/* ------------------------------ Conversation actions ----------------------- */

/** POST /conversations/:id/takeover — pause AI; human handles. */
export const TakeoverBody = z.object({ assignToMe: z.boolean().default(true) });
export type TakeoverBody = z.infer<typeof TakeoverBody>;

/** POST /conversations/:id/giveback — return to AI; optional immediate AI reply to the last customer message. */
export const GivebackBody = z.object({ replyNow: z.boolean().default(false) });
export type GivebackBody = z.infer<typeof GivebackBody>;

/** POST /conversations/:id/assign */
export const AssignBody = z.object({ assigneeUserId: Id.nullable() });
export type AssignBody = z.infer<typeof AssignBody>;

/** PATCH /conversations/:id/status */
export const UpdateConversationStatusBody = z.object({ status: ConversationStatus });
export type UpdateConversationStatusBody = z.infer<typeof UpdateConversationStatusBody>;

/** PUT /conversations/:id/tags — replaces the tag set. */
export const SetConversationTagsBody = z.object({ tagIds: z.array(Id).max(20) });
export type SetConversationTagsBody = z.infer<typeof SetConversationTagsBody>;

/* ----------------------------------- Notes --------------------------------- */

export const Note = z.object({
  id: Id,
  conversationId: Id,
  author: UserRef.nullable(),
  body: z.string(),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});
export type Note = z.infer<typeof Note>;
export const NotesResponse = z.object({ items: z.array(Note) });
export type NotesResponse = z.infer<typeof NotesResponse>;
export const CreateNoteBody = z.object({ body: z.string().trim().min(1).max(4000) });
export type CreateNoteBody = z.infer<typeof CreateNoteBody>;
export const NoteParams = z.object({ conversationId: Id, noteId: Id });
export type NoteParams = z.infer<typeof NoteParams>;
/** PATCH /conversations/:conversationId/notes/:noteId — author only. */
export const UpdateNoteBody = z.object({ body: z.string().trim().min(1).max(4000) });
export type UpdateNoteBody = z.infer<typeof UpdateNoteBody>;
