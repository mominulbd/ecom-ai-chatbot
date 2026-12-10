import { Queue } from "bullmq";
import { Redis } from "ioredis";
import { createDb, eq, pingDb, webhookEvents, type Database } from "@ecom/db";
import { InboundEventJob, JOB_IDS, QUEUE_DEFAULTS, QUEUES } from "@ecom/contracts";
import type { IngestEnv } from "@ecom/shared";
import type { InboundQueue, StoredWebhook, WebhookStore } from "./app.js";

export function createWebhookStore(db: Database): WebhookStore {
  return {
    async insert(row): Promise<StoredWebhook> {
      // webhook_events is a platform table (no RLS): the workspace is resolved later by the normalizer.
      const inserted = await db
        .insert(webhookEvents)
        .values({ provider: row.provider, object: row.object, dedupeKey: row.dedupeKey, signatureOk: true, body: row.body, status: "received" })
        .onConflictDoNothing({ target: webhookEvents.dedupeKey })
        .returning({ id: webhookEvents.id, status: webhookEvents.status });
      const first = inserted[0];
      if (first) return { id: first.id, inserted: true, status: first.status };
      const existing = await db
        .select({ id: webhookEvents.id, status: webhookEvents.status })
        .from(webhookEvents)
        .where(eq(webhookEvents.dedupeKey, row.dedupeKey))
        .limit(1);
      const row0 = existing[0];
      if (!row0) throw new Error("webhook_events dedupe conflict but row not found");
      return { id: row0.id, inserted: false, status: row0.status };
    },
    ping: () => pingDb(db),
  };
}

export function createInboundQueue(env: IngestEnv): { queue: InboundQueue; close: () => Promise<void> } {
  const connection = new Redis(env.REDIS_URL, { connectionName: "ecom-ingest", maxRetriesPerRequest: null, enableReadyCheck: true });
  const d = QUEUE_DEFAULTS[QUEUES.inboundEvent];
  const q = new Queue(QUEUES.inboundEvent, {
    connection,
    prefix: `${env.REDIS_PREFIX}:bull`,
    defaultJobOptions: {
      attempts: d.attempts,
      backoff: { type: "exponential", delay: d.backoffMs },
      removeOnComplete: { age: d.removeOnCompleteAge },
      removeOnFail: { age: d.removeOnFailAge },
    },
  });
  return {
    queue: {
      async enqueue(job) {
        const payload = InboundEventJob.parse({ ...job, replay: false });
        await q.add(QUEUES.inboundEvent, payload, { jobId: JOB_IDS.inbound(payload.webhookEventId) });
      },
      async ping() {
        const start = performance.now();
        await connection.ping();
        return Math.round(performance.now() - start);
      },
    },
    async close() {
      await q.close().catch(() => undefined);
      await connection.quit().catch(() => undefined);
    },
  };
}

export function createIngestDb(env: IngestEnv): Database {
  return createDb({ url: env.DATABASE_URL, max: env.DATABASE_POOL_MAX, statementTimeoutMs: 5_000, appName: "ecom-ingest" });
}
