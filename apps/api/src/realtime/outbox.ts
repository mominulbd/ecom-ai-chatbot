import { ConversationEvent, InboxEvent, RT_CHANNELS, UserEvent } from "@ecom/contracts";
import { outboxEvents, type Tx } from "@ecom/db";
import { AppError } from "@ecom/shared";

type Distribute<E> = E extends { type: infer T; payload: infer P } ? { type: T; payload: P } : never;
export type InboxEventInput = Distribute<InboxEvent>;
export type ConversationEventInput = Distribute<ConversationEvent>;
export type UserEventInput = Distribute<UserEvent>;

/** One realtime event to relay after commit (transactional outbox, topic "realtime"). */
export type RealtimeOutboxItem =
  | { to: "inbox"; event: InboxEventInput }
  | { to: "conversation"; conversationId: string; event: ConversationEventInput }
  | { to: "user"; userId: string; event: UserEventInput };

/**
 * Writes realtime events into `outbox_events` inside the caller's tenant transaction, so they are published
 * (by the worker "outbox" role) only if the domain change commits. Framework-free: usable from Nest services
 * and from the worker.
 *
 * Row shape: topic = "realtime", destination = Centrifugo channel, event_type = event.type,
 * payload = the full envelope `{ type, at, payload }` validated against the contracts schema
 * (publish it to Centrifugo as-is).
 */
export async function writeRealtimeOutbox(tx: Tx, workspaceId: string, items: RealtimeOutboxItem[], at: Date = new Date()): Promise<void> {
  if (items.length === 0) return;
  const iso = at.toISOString();
  const rows = items.map((item) => {
    const envelope = { type: item.event.type, at: iso, payload: item.event.payload };
    let channel: string;
    let parsed: { success: boolean; error?: { message: string } };
    switch (item.to) {
      case "inbox":
        channel = RT_CHANNELS.inbox(workspaceId);
        parsed = InboxEvent.safeParse(envelope);
        break;
      case "conversation":
        channel = RT_CHANNELS.conversation(item.conversationId);
        parsed = ConversationEvent.safeParse(envelope);
        break;
      case "user":
        channel = RT_CHANNELS.user(item.userId);
        parsed = UserEvent.safeParse(envelope);
        break;
    }
    if (!parsed.success) {
      // A schema mismatch is a programming error: fail the write instead of emitting an event clients cannot parse.
      throw new AppError("INTERNAL", `Invalid realtime event ${item.event.type}: ${parsed.error?.message ?? "schema mismatch"}`);
    }
    return {
      workspaceId,
      topic: "realtime",
      destination: channel,
      eventType: item.event.type,
      payload: envelope as Record<string, unknown>,
    };
  });
  await tx.insert(outboxEvents).values(rows);
}
