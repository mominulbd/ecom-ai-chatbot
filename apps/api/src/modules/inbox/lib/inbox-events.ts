import type { ConversationListItem, Message } from "@ecom/contracts";
import type { Tx } from "@ecom/db";
import { writeRealtimeOutbox, type RealtimeOutboxItem } from "../../../realtime/outbox.js";
import { loadConversationItem } from "./conversations.repo.js";

export interface ConversationChangeOptions {
  /** Also emit `conversation.state` on conv:{id} (status / aiMode / assignee / handoff changed). */
  state?: boolean;
  /** Also emit `counts.changed` on inbox:{ws} (badge counts may have changed). */
  counts?: boolean;
  /** New thread messages to emit as `message.created`. */
  messages?: Message[];
  /** Extra events in the same outbox batch. */
  extra?: RealtimeOutboxItem[];
}

/**
 * Emits the realtime events for a changed conversation through the transactional outbox:
 * inbox:{ws} conversation.upserted (+ counts.changed) and conv:{id} conversation.state / message.created.
 * Returns the fresh list item (null when the conversation does not exist in this workspace).
 */
export async function emitConversationChanged(
  tx: Tx,
  workspaceId: string,
  conversationId: string,
  opts: ConversationChangeOptions = {},
): Promise<ConversationListItem | null> {
  const item = await loadConversationItem(tx, workspaceId, conversationId);
  if (!item) return null;
  const events: RealtimeOutboxItem[] = [];
  for (const m of opts.messages ?? []) events.push({ to: "conversation", conversationId, event: { type: "message.created", payload: m } });
  events.push({ to: "inbox", event: { type: "conversation.upserted", payload: item } });
  if (opts.state) {
    events.push({
      to: "conversation",
      conversationId,
      event: {
        type: "conversation.state",
        payload: {
          conversationId,
          status: item.status,
          aiMode: item.aiMode,
          assigneeId: item.assignee?.id ?? null,
          handoffReason: item.handoffReason,
        },
      },
    });
  }
  if (opts.counts) events.push({ to: "inbox", event: { type: "counts.changed", payload: {} } });
  events.push(...(opts.extra ?? []));
  await writeRealtimeOutbox(tx, workspaceId, events);
  return item;
}
