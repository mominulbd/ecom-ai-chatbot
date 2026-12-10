import { z } from "zod";
import { AiMode, ConversationStatus, DeliveryStatus, Id, IsoDateTime, OrderStatus } from "./common.js";
import { ConversationListItem, Message, Note } from "./inbox.js";
import { Comment } from "./comments.js";
import { ChannelHealth } from "./channels.js";
import { WhatsAppTemplate } from "./whatsapp-templates.js";

/**
 * Centrifugo channels. Namespaces (configure in centrifugo config.json): inbox, conv, user, admin.
 * - `inbox:{workspaceId}`   all members of the workspace. List-level events only (no message bodies).
 * - `conv:{conversationId}` agents with the thread open. Full message payloads.
 * - `user:{userId}`         personal notifications.
 * - `admin:platform`        platform admins (channel health, webhook failures).
 * All channels are private: clients get a subscription token from POST /api/v1/realtime/subscribe-token
 * (the API checks membership / conversation access before signing).
 */
export const RT_CHANNELS = {
  inbox: (workspaceId: string) => `inbox:${workspaceId}`,
  conversation: (conversationId: string) => `conv:${conversationId}`,
  user: (userId: string) => `user:${userId}`,
  admin: () => "admin:platform",
} as const;

export const RT_NAMESPACES = ["inbox", "conv", "user", "admin"] as const;
export type RtNamespace = (typeof RT_NAMESPACES)[number];

/** Parses "ns:id" into parts; returns null for unknown namespaces. */
export function parseRtChannel(channel: string): { ns: RtNamespace; id: string } | null {
  const idx = channel.indexOf(":");
  if (idx <= 0) return null;
  const ns = channel.slice(0, idx) as RtNamespace;
  if (!RT_NAMESPACES.includes(ns)) return null;
  return { ns, id: channel.slice(idx + 1) };
}

const envelope = <T extends string, P extends z.ZodType>(type: T, payload: P) =>
  z.object({ type: z.literal(type), at: IsoDateTime, payload });

/* ------------------------------ inbox:{workspaceId} ------------------------ */

export const InboxEvent = z.discriminatedUnion("type", [
  /** New or changed conversation row (status, assignee, preview, unread, aiMode, tags). */
  envelope("conversation.upserted", ConversationListItem),
  envelope("conversation.removed", z.object({ conversationId: Id })),
  envelope("counts.changed", z.object({})),
  envelope("comment.upserted", Comment),
  envelope("order.upserted", z.object({ orderId: Id, number: z.number().int(), status: OrderStatus, totalMinor: z.number().int() })),
  envelope("channel.health_changed", z.object({ channelId: Id, health: ChannelHealth })),
  envelope("handoff.requested", z.object({ conversationId: Id, reason: z.string(), contactName: z.string() })),
  /** A WhatsApp template was created, synced or changed status/quality (webhook). */
  envelope("whatsapp_template.updated", WhatsAppTemplate),
  envelope("whatsapp_template.removed", z.object({ templateId: Id, channelConnectionId: Id })),
]);
export type InboxEvent = z.infer<typeof InboxEvent>;

/* ------------------------------ conv:{conversationId} ---------------------- */

export const ConversationEvent = z.discriminatedUnion("type", [
  envelope("message.created", Message),
  envelope(
    "message.updated",
    z.object({
      messageId: Id,
      clientMessageId: z.string().nullable(),
      deliveryStatus: DeliveryStatus,
      error: z.object({ code: z.string(), message: z.string() }).nullable(),
    }),
  ),
  /** A transcript or rehosted attachment was added to an existing message (upsert by id). */
  envelope("message.content_updated", Message),
  envelope("note.created", Note),
  envelope("note.updated", Note),
  envelope("note.deleted", z.object({ noteId: Id })),
  envelope(
    "conversation.state",
    z.object({ conversationId: Id, status: ConversationStatus, aiMode: AiMode, assigneeId: Id.nullable(), handoffReason: z.string().nullable() }),
  ),
  /** AI is composing (shown as a violet typing indicator). */
  envelope("ai.typing", z.object({ conversationId: Id, typing: z.boolean() })),
  envelope("agent.typing", z.object({ conversationId: Id, userId: Id, name: z.string(), typing: z.boolean() })),
]);
export type ConversationEvent = z.infer<typeof ConversationEvent>;

/* ------------------------------ user:{userId} ------------------------------ */

export const UserEvent = z.discriminatedUnion("type", [
  envelope(
    "notification",
    z.object({
      id: z.string(),
      kind: z.enum(["assigned", "handoff", "channel_broken", "order_created", "invite_accepted"]),
      workspaceId: Id,
      /** i18n key + params; the client renders in the current UI language. */
      titleKey: z.string(),
      params: z.record(z.string(), z.string()).default({}),
      href: z.string().nullable(),
    }),
  ),
  envelope("session.revoked", z.object({ reason: z.string() })),
  envelope("membership.changed", z.object({ workspaceId: Id })),
]);
export type UserEvent = z.infer<typeof UserEvent>;

/* ------------------------------ admin:platform ----------------------------- */

export const AdminEvent = z.discriminatedUnion("type", [
  envelope("channel.health_changed", z.object({ workspaceId: Id, channelId: Id, health: ChannelHealth })),
  envelope("webhook.failed", z.object({ eventId: Id, provider: z.string(), error: z.string().nullable() })),
]);
export type AdminEvent = z.infer<typeof AdminEvent>;

export type RealtimeEvent = InboxEvent | ConversationEvent | UserEvent | AdminEvent;
