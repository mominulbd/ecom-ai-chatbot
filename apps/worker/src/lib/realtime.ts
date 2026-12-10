import type { JobsOptions } from "bullmq";
import {
  QUEUE_SCHEMAS,
  RT_CHANNELS,
  type AdminEvent,
  type ConversationEvent,
  type InboxEvent,
  type QueueInputs,
  type QueueName,
  type UserEvent,
} from "@ecom/contracts";
import { outboxEvents, type Tx } from "@ecom/db";
import type { Logger } from "@ecom/shared";

type Distribute<E> = E extends { type: infer T; payload: infer P } ? { type: T; payload: P } : never;
export type InboxEventInput = Distribute<InboxEvent>;
export type ConversationEventInput = Distribute<ConversationEvent>;
export type UserEventInput = Distribute<UserEvent>;
export type AdminEventInput = Distribute<AdminEvent>;

export function envelope<E extends { type: string; payload: unknown }>(e: E): { type: string; at: string; payload: unknown } {
  return { type: e.type, at: new Date().toISOString(), payload: e.payload };
}

/**
 * Direct Centrifugo publisher (server HTTP API). Best effort: never throws.
 * Use it for ephemeral events (typing) and for the outbox relay. Events tied to a DB write go through the outbox.
 */
export class RealtimePublisher {
  constructor(
    private readonly apiUrl: string,
    private readonly apiKey: string,
    private readonly log: Logger,
  ) {}

  /** Returns true when Centrifugo accepted the publication. */
  async publish(channel: string, data: unknown): Promise<boolean> {
    try {
      const res = await fetch(`${this.apiUrl.replace(/\/$/, "")}/publish`, {
        method: "POST",
        headers: { "content-type": "application/json", "X-API-Key": this.apiKey },
        body: JSON.stringify({ channel, data }),
        signal: AbortSignal.timeout(3_000),
      });
      if (!res.ok) {
        this.log.warn({ channel, status: res.status }, "centrifugo publish failed");
        return false;
      }
      const body = (await res.json().catch(() => ({}))) as { error?: { code: number; message: string } };
      if (body.error) {
        this.log.warn({ channel, error: body.error }, "centrifugo publish error");
        return false;
      }
      return true;
    } catch (err) {
      this.log.warn({ channel, err: (err as Error).message }, "centrifugo unreachable");
      return false;
    }
  }

  publishConversation(conversationId: string, event: ConversationEventInput): Promise<boolean> {
    return this.publish(RT_CHANNELS.conversation(conversationId), envelope(event));
  }
  publishInbox(workspaceId: string, event: InboxEventInput): Promise<boolean> {
    return this.publish(RT_CHANNELS.inbox(workspaceId), envelope(event));
  }
  publishAdmin(event: AdminEventInput): Promise<boolean> {
    return this.publish(RT_CHANNELS.admin(), envelope(event));
  }
}

/* ----------------------------- transactional outbox ----------------------------- */

/** Queue outbox payload (`{ job, opts }`, @ecom/contracts OutboxQueuePayload) so BullMQ options survive the relay. */
export interface OutboxQueuePayload {
  job: unknown;
  opts?: Pick<JobsOptions, "jobId" | "delay" | "priority" | "deduplication">;
}

/**
 * Collects outbox rows for one tenant transaction. Call `flush(tx)` before the transaction commits;
 * the `outbox` worker role relays the rows to Centrifugo / BullMQ.
 */
export class Outbox {
  private readonly rows: Array<typeof outboxEvents.$inferInsert> = [];

  constructor(private readonly workspaceId: string) {}

  conversation(conversationId: string, event: ConversationEventInput): this {
    return this.realtime(RT_CHANNELS.conversation(conversationId), event);
  }
  inbox(event: InboxEventInput): this {
    return this.realtime(RT_CHANNELS.inbox(this.workspaceId), event);
  }
  user(userId: string, event: UserEventInput): this {
    return this.realtime(RT_CHANNELS.user(userId), event);
  }
  admin(event: AdminEventInput): this {
    return this.realtime(RT_CHANNELS.admin(), event);
  }

  private realtime(channel: string, event: { type: string; payload: unknown }): this {
    this.rows.push({
      workspaceId: this.workspaceId,
      topic: "realtime",
      destination: channel,
      eventType: event.type,
      payload: envelope(event) as Record<string, unknown>,
    });
    return this;
  }

  /** Enqueue a job once the transaction commits (payload validated now, so bad jobs fail the transaction). */
  job<K extends QueueName>(name: K, data: QueueInputs[K], opts?: OutboxQueuePayload["opts"]): this {
    const job = QUEUE_SCHEMAS[name].parse(data);
    const payload: OutboxQueuePayload = { job, ...(opts ? { opts } : {}) };
    this.rows.push({
      workspaceId: this.workspaceId,
      topic: "queue",
      destination: name,
      eventType: name,
      payload: payload as unknown as Record<string, unknown>,
    });
    return this;
  }

  get size(): number {
    return this.rows.length;
  }

  async flush(tx: Tx): Promise<void> {
    if (this.rows.length === 0) return;
    await tx.insert(outboxEvents).values(this.rows.splice(0));
  }
}
