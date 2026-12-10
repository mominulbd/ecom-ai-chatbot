import { sql } from "drizzle-orm";
import { boolean, index, integer, jsonb, pgTable, primaryKey, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import type { AiMessageMeta, CommentIntent, MessageContent } from "@ecom/contracts";
import { createdAt, pk, timestamps, tsz } from "./_helpers.js";
import {
  aiMode,
  channelType,
  conversationStatus,
  deliveryStatus,
  messageDirection,
  replyActor,
  senderType,
} from "./enums.js";
import { users } from "./auth.js";
import { workspaces } from "./tenancy.js";
import { channelConnections } from "./channels.js";

/* --------------------------------- Contacts --------------------------------- */

export const contacts = pgTable(
  "contacts",
  {
    id: pk(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    displayName: text("display_name").notNull(),
    avatarUrl: text("avatar_url"),
    /** Normalized BD mobile "01XXXXXXXXX". */
    phone: text("phone"),
    email: text("email"),
    address: text("address"),
    district: text("district"),
    area: text("area"),
    notes: text("notes"),
    locale: text("locale"),
    /** Structured profile the AI keeps up to date (preferences, sizes...). */
    profile: jsonb("profile").$type<Record<string, unknown>>().notNull().default({}),
    lastSeenAt: tsz("last_seen_at"),
    ...timestamps(),
    deletedAt: tsz("deleted_at"),
  },
  (t) => [
    index("contacts_ws_created_idx").on(t.workspaceId, t.createdAt.desc()),
    index("contacts_ws_phone_idx")
      .on(t.workspaceId, t.phone)
      .where(sql`${t.phone} is not null`),
    index("contacts_name_trgm_idx").using("gin", t.displayName.op("gin_trgm_ops")),
  ],
);

/** Per-channel identity (PSID / IGSID / wa_id) of a contact. */
export const contactIdentities = pgTable(
  "contact_identities",
  {
    id: pk(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    contactId: uuid("contact_id")
      .notNull()
      .references(() => contacts.id, { onDelete: "cascade" }),
    channelConnectionId: uuid("channel_connection_id")
      .notNull()
      .references(() => channelConnections.id, { onDelete: "cascade" }),
    channelType: channelType("channel_type").notNull(),
    externalUserId: text("external_user_id").notNull(),
    username: text("username"),
    profile: jsonb("profile").$type<Record<string, unknown>>().notNull().default({}),
    lastInboundAt: tsz("last_inbound_at"),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("identity_channel_external_uq").on(t.channelConnectionId, t.externalUserId),
    index("identity_contact_idx").on(t.contactId),
  ],
);

/* ------------------------------- Conversations ------------------------------ */

export const conversations = pgTable(
  "conversations",
  {
    id: pk(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    contactId: uuid("contact_id")
      .notNull()
      .references(() => contacts.id, { onDelete: "cascade" }),
    contactIdentityId: uuid("contact_identity_id")
      .notNull()
      .references(() => contactIdentities.id, { onDelete: "cascade" }),
    channelConnectionId: uuid("channel_connection_id")
      .notNull()
      .references(() => channelConnections.id, { onDelete: "cascade" }),
    /** messenger | instagram | whatsapp (never fb_comments). */
    channel: channelType("channel").notNull(),
    status: conversationStatus("status").notNull().default("open"),
    aiMode: aiMode("ai_mode").notNull().default("ai"),
    /** takeover | handoff | echo | channel_disabled | workspace_disabled */
    aiPausedReason: text("ai_paused_reason"),
    handoffReason: text("handoff_reason"),
    handoffSummary: text("handoff_summary"),
    handoffAt: tsz("handoff_at"),
    assigneeUserId: uuid("assignee_user_id").references(() => users.id, { onDelete: "set null" }),
    lastMessageAt: tsz("last_message_at"),
    lastMessagePreview: text("last_message_preview"),
    lastMessageDirection: messageDirection("last_message_direction"),
    /** Drives the 24h messaging window (window closes at +24h). */
    lastCustomerMessageAt: tsz("last_customer_message_at"),
    unreadCount: integer("unread_count").notNull().default(0),
    /** Rolling AI summary of older turns. */
    summary: text("summary"),
    closedAt: tsz("closed_at"),
    ...timestamps(),
  },
  (t) => [
    index("conv_ws_status_last_idx").on(t.workspaceId, t.status, t.lastMessageAt.desc()),
    index("conv_ws_assignee_idx").on(t.workspaceId, t.assigneeUserId, t.status, t.lastMessageAt.desc()),
    index("conv_ws_aimode_idx").on(t.workspaceId, t.aiMode, t.status),
    index("conv_contact_idx").on(t.contactId),
    /** One non-closed thread per contact identity. */
    uniqueIndex("conv_identity_open_uq")
      .on(t.contactIdentityId)
      .where(sql`${t.status} <> 'closed'`),
  ],
);

/**
 * Messages (not partitioned in L1; see research/10 §3.5 for the monthly partition plan).
 * Outbound messages are written BEFORE the send (delivery_status queued) with an idempotency key,
 * then outbound.send updates status/external_id (at-most-once per key).
 */
export const messages = pgTable(
  "messages",
  {
    id: pk(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    channelConnectionId: uuid("channel_connection_id")
      .notNull()
      .references(() => channelConnections.id, { onDelete: "cascade" }),
    direction: messageDirection("direction").notNull(),
    senderType: senderType("sender_type").notNull(),
    senderUserId: uuid("sender_user_id").references(() => users.id, { onDelete: "set null" }),
    /** Where an outbound message came from: app | page_inbox (echo) | wa_business_app (coexistence echo) | playbook. */
    origin: text("origin"),
    content: jsonb("content").$type<MessageContent>().notNull(),
    /** Plain text rendering for search/preview. */
    text: text("text"),
    /** Provider message id (mid / wamid). */
    externalId: text("external_id"),
    deliveryStatus: deliveryStatus("delivery_status").notNull().default("pending"),
    errorCode: text("error_code"),
    errorMessage: text("error_message"),
    clientMessageId: text("client_message_id"),
    idempotencyKey: text("idempotency_key"),
    replyToMessageId: uuid("reply_to_message_id"),
    aiMeta: jsonb("ai_meta").$type<AiMessageMeta>(),
    sendAttempts: integer("send_attempts").notNull().default(0),
    /** Provider timestamp; display ordering key. */
    sentAt: tsz("sent_at").notNull().defaultNow(),
    deliveredAt: tsz("delivered_at"),
    readAt: tsz("read_at"),
    ...timestamps(),
  },
  (t) => [
    index("msg_conv_sent_idx").on(t.conversationId, t.sentAt.desc()),
    uniqueIndex("msg_channel_external_uq")
      .on(t.channelConnectionId, t.externalId)
      .where(sql`${t.externalId} is not null`),
    uniqueIndex("msg_ws_idempotency_uq")
      .on(t.workspaceId, t.idempotencyKey)
      .where(sql`${t.idempotencyKey} is not null`),
    index("msg_ws_failed_idx")
      .on(t.workspaceId, t.createdAt.desc())
      .where(sql`${t.deliveryStatus} in ('failed', 'unknown')`),
  ],
);

export const notes = pgTable(
  "notes",
  {
    id: pk(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    authorUserId: uuid("author_user_id").references(() => users.id, { onDelete: "set null" }),
    body: text("body").notNull(),
    ...timestamps(),
    deletedAt: tsz("deleted_at"),
  },
  (t) => [index("notes_conv_idx").on(t.conversationId, t.createdAt)],
);

export const tags = pgTable(
  "tags",
  {
    id: pk(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    color: text("color").notNull().default("#4F46E5"),
    ...timestamps(),
  },
  (t) => [uniqueIndex("tags_ws_name_uq").on(t.workspaceId, t.name)],
);

export const conversationTags = pgTable(
  "conversation_tags",
  {
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    tagId: uuid("tag_id")
      .notNull()
      .references(() => tags.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.conversationId, t.tagId] }), index("conv_tags_tag_idx").on(t.tagId)],
);

/* --------------------------------- Comments --------------------------------- */

/** FB Page / IG post comments with reply state. */
export const comments = pgTable(
  "comments",
  {
    id: pk(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    channelConnectionId: uuid("channel_connection_id")
      .notNull()
      .references(() => channelConnections.id, { onDelete: "cascade" }),
    /** fb_comments | instagram */
    channel: channelType("channel").notNull(),
    postExternalId: text("post_external_id").notNull(),
    postPermalink: text("post_permalink"),
    postPreview: text("post_preview"),
    postThumbnailUrl: text("post_thumbnail_url"),
    externalId: text("external_id").notNull(),
    parentExternalId: text("parent_external_id"),
    authorExternalId: text("author_external_id").notNull(),
    authorName: text("author_name").notNull(),
    contactId: uuid("contact_id").references(() => contacts.id, { onDelete: "set null" }),
    text: text("text").notNull(),
    intent: text("intent").$type<CommentIntent>(),
    isHidden: boolean("is_hidden").notNull().default(false),
    /** Comment authored by the page itself (our reply) — not shown as a customer comment. */
    isOwn: boolean("is_own").notNull().default(false),
    publicReplyText: text("public_reply_text"),
    publicReplyBy: replyActor("public_reply_by"),
    publicReplyExternalId: text("public_reply_external_id"),
    publicRepliedAt: tsz("public_replied_at"),
    privateReplyText: text("private_reply_text"),
    privateReplyBy: replyActor("private_reply_by"),
    privateRepliedAt: tsz("private_replied_at"),
    privateReplyConversationId: uuid("private_reply_conversation_id").references(() => conversations.id, { onDelete: "set null" }),
    error: text("error"),
    commentedAt: tsz("commented_at").notNull(),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("comments_channel_external_uq").on(t.channelConnectionId, t.externalId),
    index("comments_ws_created_idx").on(t.workspaceId, t.commentedAt.desc()),
    index("comments_ws_post_idx").on(t.workspaceId, t.postExternalId),
  ],
);
