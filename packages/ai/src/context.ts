import type { ChannelType, MessageContent } from "@ecom/contracts";
import { and, contacts, conversations, desc, eq, messages, ne, type Tx } from "@ecom/db";
import type { AgentMessage } from "./prompt.js";

export interface ConversationContext {
  conversationId: string;
  channel: ChannelType;
  aiMode: string;
  status: string;
  summary: string | null;
  contact: { id: string; name: string | null; phone: string | null; district: string | null; address: string | null } | null;
  messages: AgentMessage[];
  /** No AI message has been sent in this conversation yet (the disclosure must go first). */
  isFirstAiReply: boolean;
}

/** Renders stored message content as plain text for the model. Returns null for internal-only content. */
export function contentToText(content: MessageContent | null, fallback: string | null): string | null {
  if (!content) return fallback;
  switch (content.type) {
    case "text":
      return content.text;
    case "media": {
      const parts: string[] = [];
      for (const a of content.attachments) {
        if (a.kind === "audio") parts.push(a.transcript ? `[voice note] ${a.transcript}` : "[voice note, not transcribed]");
        else parts.push(`[${a.kind}${a.fileName ? `: ${a.fileName}` : ""}]`);
      }
      if (content.text) parts.push(content.text);
      return parts.join(" ");
    }
    case "products":
      return [content.text, `[product cards: ${content.products.map((p) => p.title).join(", ")}]`].filter(Boolean).join(" ");
    case "order_confirmation":
      return `${content.text} [order #${content.orderNumber}${content.confirmed ? ", confirmed" : ", awaiting confirmation"}]`;
    case "postback":
      return `[button] ${content.title}`;
    case "location":
      return `[location] ${content.label ?? `${content.latitude},${content.longitude}`}`;
    case "template":
      return content.text ?? `[template ${content.name}]`;
    case "event":
      return null;
    case "unsupported":
      return content.text ?? `[${content.providerType}]`;
  }
}

/** Loads what the agent needs for a conversation (tenant transaction required). */
export async function loadConversationContext(tx: Tx, workspaceId: string, conversationId: string, limit = 30): Promise<ConversationContext | null> {
  const [conv] = await tx
    .select()
    .from(conversations)
    .where(and(eq(conversations.workspaceId, workspaceId), eq(conversations.id, conversationId)))
    .limit(1);
  if (!conv) return null;

  const [contactRow] = await tx
    .select({ id: contacts.id, name: contacts.displayName, phone: contacts.phone, district: contacts.district, address: contacts.address })
    .from(contacts)
    .where(and(eq(contacts.workspaceId, workspaceId), eq(contacts.id, conv.contactId)))
    .limit(1);

  const rows = await tx
    .select({ senderType: messages.senderType, content: messages.content, text: messages.text, sentAt: messages.sentAt })
    .from(messages)
    .where(and(eq(messages.workspaceId, workspaceId), eq(messages.conversationId, conversationId), ne(messages.deliveryStatus, "failed")))
    .orderBy(desc(messages.sentAt))
    .limit(limit);

  const [anyAi] = await tx
    .select({ id: messages.id })
    .from(messages)
    .where(and(eq(messages.workspaceId, workspaceId), eq(messages.conversationId, conversationId), eq(messages.senderType, "ai")))
    .limit(1);

  const history: AgentMessage[] = [];
  for (const r of rows.reverse()) {
    const text = contentToText(r.content, r.text);
    if (!text || !text.trim()) continue;
    history.push({ role: r.senderType, text, at: r.sentAt.toISOString() });
  }

  return {
    conversationId,
    channel: conv.channel,
    aiMode: conv.aiMode,
    status: conv.status,
    summary: conv.summary,
    contact: contactRow ? { id: contactRow.id, name: contactRow.name, phone: contactRow.phone, district: contactRow.district, address: contactRow.address } : null,
    messages: history,
    isFirstAiReply: !anyAi,
  };
}
