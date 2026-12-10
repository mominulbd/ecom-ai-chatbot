import type { Message, MessageContent } from "@ecom/contracts";
import type { SQL } from "drizzle-orm";
import { and, desc, eq, messages, sql, users, type Tx } from "@ecom/db";
import { iso } from "./conversations.repo.js";

const messageColumns = {
  id: messages.id,
  conversationId: messages.conversationId,
  direction: messages.direction,
  senderType: messages.senderType,
  senderId: users.id,
  senderName: users.name,
  senderImage: users.image,
  content: messages.content,
  text: messages.text,
  deliveryStatus: messages.deliveryStatus,
  errorCode: messages.errorCode,
  errorMessage: messages.errorMessage,
  aiMeta: messages.aiMeta,
  clientMessageId: messages.clientMessageId,
  sentAt: messages.sentAt,
  createdAt: messages.createdAt,
  sortKey: sql<string>`${messages.sentAt}::text`,
};

export type MessageRow = {
  id: string;
  conversationId: string;
  direction: Message["direction"];
  senderType: Message["senderType"];
  senderId: string | null;
  senderName: string | null;
  senderImage: string | null;
  content: MessageContent;
  text: string | null;
  deliveryStatus: Message["deliveryStatus"];
  errorCode: string | null;
  errorMessage: string | null;
  aiMeta: Message["ai"];
  clientMessageId: string | null;
  sentAt: Date;
  createdAt: Date;
  sortKey: string;
};

export function selectMessageRows(tx: Tx, where: SQL, limit: number): Promise<MessageRow[]> {
  return tx
    .select(messageColumns)
    .from(messages)
    .leftJoin(users, eq(users.id, messages.senderUserId))
    .where(where)
    .orderBy(desc(messages.sentAt), desc(messages.id))
    .limit(limit) as Promise<MessageRow[]>;
}

export function toMessage(row: MessageRow): Message {
  return {
    id: row.id,
    conversationId: row.conversationId,
    direction: row.direction,
    senderType: row.senderType,
    sender: row.senderId ? { id: row.senderId, name: row.senderName ?? "", image: row.senderImage } : null,
    content: row.content,
    text: row.text,
    deliveryStatus: row.deliveryStatus,
    error: row.errorCode ? { code: row.errorCode, message: row.errorMessage ?? "" } : null,
    ai: row.aiMeta ?? null,
    clientMessageId: row.clientMessageId,
    sentAt: row.sentAt.toISOString(),
    createdAt: iso(row.createdAt),
  };
}

export async function loadMessage(tx: Tx, workspaceId: string, messageId: string): Promise<Message | null> {
  const [row] = await selectMessageRows(tx, and(eq(messages.workspaceId, workspaceId), eq(messages.id, messageId)) ?? sql`false`, 1);
  return row ? toMessage(row) : null;
}

/** Plain-text rendering of content for previews / search (messages.text, conversations.last_message_preview). */
export function contentText(content: MessageContent): string | null {
  switch (content.type) {
    case "text":
      return content.text;
    case "media":
      return content.text ?? null;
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
    case "unsupported":
      return null;
  }
}

/** Short preview for the conversation list (single line, max 140 chars). */
export function previewOf(content: MessageContent): string | null {
  const text = contentText(content);
  if (text) {
    const oneLine = text.replace(/\s+/g, " ").trim();
    return oneLine.length > 140 ? `${oneLine.slice(0, 139)}…` : oneLine;
  }
  if (content.type === "media") {
    const kind = content.attachments[0]?.kind ?? "file";
    return `[${kind}]`;
  }
  return null;
}

/**
 * Inserts an internal "event" line into a thread (e.g. "AI paused because the page replied from Business Suite").
 * System lines are never sent to the customer (delivery_status = sent, no job) and do not change the list preview.
 * Usage rollups must exclude sender_type = 'system'.
 */
export async function insertSystemEvent(
  tx: Tx,
  input: { workspaceId: string; conversationId: string; channelConnectionId: string; event: string; params?: Record<string, string>; actorUserId?: string | null; at?: Date },
): Promise<Message> {
  const content: MessageContent = { type: "event", event: input.event, ...(input.params ? { params: input.params } : {}) };
  const [row] = await tx
    .insert(messages)
    .values({
      workspaceId: input.workspaceId,
      conversationId: input.conversationId,
      channelConnectionId: input.channelConnectionId,
      direction: "outbound",
      senderType: "system",
      senderUserId: input.actorUserId ?? null,
      origin: "system",
      content,
      text: null,
      deliveryStatus: "sent",
      sentAt: input.at ?? new Date(),
    })
    .returning({ id: messages.id });
  const msg = await loadMessage(tx, input.workspaceId, row!.id);
  return msg!;
}
