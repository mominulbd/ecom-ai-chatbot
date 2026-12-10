import { Global, Injectable, Module, type OnApplicationShutdown } from "@nestjs/common";
import { Queue, type JobsOptions } from "bullmq";
import type { Redis } from "ioredis";
import { QUEUE_DEFAULTS, QUEUE_NAMES, QUEUE_SCHEMAS, type QueueInputs, type QueueName, type QueuePayloads } from "@ecom/contracts";
import { getApiEnv } from "../config/config.module.js";
import { createRedis } from "../redis/redis.module.js";
import { parseOrThrow } from "../common/zod.js";

/**
 * Producer side of BullMQ (consumers live in apps/worker). Payloads are validated against
 * QUEUE_SCHEMAS from @ecom/contracts before enqueueing.
 *
 *   constructor(private readonly queues: QueueService) {}
 *   await this.queues.add("ai.reply", { workspaceId, conversationId, triggerMessageId, reason: "inbound" },
 *                         aiReplyJobOptions(conversationId)); // custom job ids must not contain ":"
 */
@Injectable()
export class QueueService implements OnApplicationShutdown {
  private readonly connection: Redis;
  private readonly queues = new Map<QueueName, Queue>();
  private readonly prefix: string;

  constructor() {
    const env = getApiEnv();
    this.prefix = `${env.REDIS_PREFIX}:bull`;
    this.connection = createRedis("ecom-api-queues", { forBullmq: true });
  }

  queue(name: QueueName): Queue {
    let q = this.queues.get(name);
    if (!q) {
      const d = QUEUE_DEFAULTS[name];
      q = new Queue(name, {
        connection: this.connection,
        prefix: this.prefix,
        defaultJobOptions: {
          attempts: d.attempts,
          backoff: { type: "exponential", delay: d.backoffMs },
          removeOnComplete: { age: d.removeOnCompleteAge },
          removeOnFail: { age: d.removeOnFailAge },
        },
      });
      this.queues.set(name, q);
    }
    return q;
  }

  /** Validates and enqueues a job. Returns the job id. */
  async add<K extends QueueName>(name: K, data: QueueInputs[K], opts: JobsOptions = {}): Promise<string> {
    const payload = parseOrThrow(QUEUE_SCHEMAS[name], data, `job ${name}`) as QueuePayloads[K];
    const job = await this.queue(name).add(name, payload, opts);
    return job.id ?? "";
  }

  /** Queue depth snapshot (health/admin). */
  async counts(): Promise<Record<string, Record<string, number>>> {
    const out: Record<string, Record<string, number>> = {};
    for (const name of QUEUE_NAMES) {
      out[name] = await this.queue(name).getJobCounts("waiting", "active", "delayed", "failed");
    }
    return out;
  }

  async ping(): Promise<number> {
    const start = performance.now();
    await this.connection.ping();
    return Math.round(performance.now() - start);
  }

  async onApplicationShutdown(): Promise<void> {
    await Promise.all([...this.queues.values()].map((q) => q.close().catch(() => undefined)));
    await this.connection.quit().catch(() => undefined);
  }
}

@Global()
@Module({
  providers: [QueueService],
  exports: [QueueService],
})
export class QueueModule {}
