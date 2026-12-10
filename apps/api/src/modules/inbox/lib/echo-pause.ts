import { and, conversations, eq, sql, type Tx } from "@ecom/db";
import { emitConversationChanged } from "./inbox-events.js";
import { insertSystemEvent } from "./messages.repo.js";

export interface EchoAutoPauseInput {
  workspaceId: string;
  conversationId: string;
  /** Provider timestamp of the echoed message. */
  echoAt?: Date;
  /** page_inbox (Meta Business Suite / Page inbox) | wa_business_app (WhatsApp coexistence). */
  origin?: string;
}

export interface EchoAutoPauseResult {
  /** true when this call switched the conversation from AI to human. */
  paused: boolean;
}

/**
 * Echo-based auto-pause (product plan §2.3 L1): when a page admin replies to the customer from outside our
 * app (Meta Business Suite, Page inbox, WhatsApp Business app), the AI must stop answering that thread.
 *
 * Called by the worker's inbound processor for an `is_echo` / `smb_message_echoes` event that does NOT match
 * a message we sent ourselves (match on external id / idempotency first). Must run inside the tenant transaction
 * (withWorkspace) that inserts the echo message. Idempotent: a conversation already in human mode is left as is.
 *
 * Writes: conversations.ai_mode = human, ai_paused_reason = echo; a system "ai_paused_echo" thread line; and the
 * realtime events (conversation.state, conversation.upserted, counts.changed, message.created) via the outbox.
 * The worker should also drop any pending debounced ai.reply job for the conversation.
 */
export async function applyEchoAutoPause(tx: Tx, input: EchoAutoPauseInput): Promise<EchoAutoPauseResult> {
  const { workspaceId, conversationId } = input;
  const [updated] = await tx
    .update(conversations)
    .set({ aiMode: "human", aiPausedReason: "echo", updatedAt: sql`now()` })
    .where(and(eq(conversations.workspaceId, workspaceId), eq(conversations.id, conversationId), eq(conversations.aiMode, "ai")))
    .returning({ channelConnectionId: conversations.channelConnectionId });
  if (!updated) return { paused: false };

  const line = await insertSystemEvent(tx, {
    workspaceId,
    conversationId,
    channelConnectionId: updated.channelConnectionId,
    event: "ai_paused_echo",
    params: { origin: input.origin ?? "page_inbox" },
    at: input.echoAt ?? new Date(),
  });
  await emitConversationChanged(tx, workspaceId, conversationId, { state: true, counts: true, messages: [line] });
  return { paused: true };
}
