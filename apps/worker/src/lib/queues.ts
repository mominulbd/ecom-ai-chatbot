import { Queue, type JobsOptions } from "bullmq";
import type { Redis } from "ioredis";
import { aiReplyJobOptions as sharedAiReplyJobOptions, JOB_IDS, QUEUE_DEFAULTS, QUEUE_SCHEMAS, type QueueInputs, type QueueName, type QueuePayloads } from "@ecom/contracts";

/** AI reply debounce window: bursts of short customer messages are merged into one turn. */
export const AI_DEBOUNCE_MS = 3_000;

export function bullPrefix(redisPrefix: string): string {
  return `${redisPrefix}:bull`;
}

export function defaultJobOptions(name: QueueName): JobsOptions {
  const d = QUEUE_DEFAULTS[name];
  return {
    attempts: d.attempts,
    backoff: { type: "exponential", delay: d.backoffMs },
    removeOnComplete: { age: d.removeOnCompleteAge },
    removeOnFail: { age: d.removeOnFailAge },
  };
}

/**
 * Producer side used inside the worker (jobs that spawn jobs, the outbox relay, the scheduler).
 * Every payload is validated against QUEUE_SCHEMAS before it is enqueued.
 */
export class QueueProducer {
  private readonly queues = new Map<QueueName, Queue>();

  constructor(
    private readonly connection: Redis,
    private readonly prefix: string,
  ) {}

  queue(name: QueueName): Queue {
    let q = this.queues.get(name);
    if (!q) {
      q = new Queue(name, { connection: this.connection, prefix: this.prefix, defaultJobOptions: defaultJobOptions(name) });
      this.queues.set(name, q);
    }
    return q;
  }

  async add<K extends QueueName>(name: K, data: QueueInputs[K], opts: JobsOptions = {}): Promise<string> {
    const payload = QUEUE_SCHEMAS[name].parse(data) as QueuePayloads[K];
    const job = await this.queue(name).add(name, payload, opts);
    return job.id ?? "";
  }

  /** Untyped variant for the outbox relay (payload validated against the queue schema). */
  async addUnknown(name: QueueName, data: unknown, opts: JobsOptions = {}): Promise<string> {
    const schema = QUEUE_SCHEMAS[name];
    const payload = schema.parse(data);
    const job = await this.queue(name).add(name, payload, opts);
    return job.id ?? "";
  }

  async close(): Promise<void> {
    await Promise.all([...this.queues.values()].map((q) => q.close().catch(() => undefined)));
  }
}

/** Debounced ai.reply options: one pending turn per conversation, replaced while delayed, serialized while active. */
export function aiReplyJobOptions(conversationId: string, delayMs = AI_DEBOUNCE_MS): JobsOptions {
  return sharedAiReplyJobOptions(conversationId, delayMs);
}

/**
 * Deterministic job ids (BullMQ ignores a duplicate id while the job is retained).
 * BullMQ rejects custom ids containing ":" (unless they have exactly 3 parts), so ids use "-" separators.
 */
export const jobIds = {
  outbound: JOB_IDS.send,
  media: (mediaAssetId: string) => `media-${mediaAssetId}`,
  playbook: (workspaceId: string, dedupeKey: string) => `pb-${workspaceId}-${dedupeKey.replace(/:/g, "-")}`,
  embedItem: (itemId: string, version: string) => `embed-item-${itemId}-${version}`,
  embedDocument: (documentId: string) => `embed-doc-${documentId}`,
  inbound: JOB_IDS.inbound,
};
