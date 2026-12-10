/**
 * apps/worker — BullMQ processors + outbox relay + scheduler, selected by WORKER_ROLES (comma list or "all"):
 *   inbound   inbound.event    webhook_events -> contacts / conversations / messages / comments / template status
 *   outbound  outbound.send    window policy + rate limits + idempotent Meta sends
 *   ai        ai.reply         debounced AI turns (@ecom/ai), handoff, order drafts
 *   media     media.rehost     Meta media -> S3/R2, voice-note transcription
 *   playbooks playbook.run     welcome + comment reply/DM
 *   knowledge knowledge.embed  Q&A / PDF chunking + embeddings
 *   usage     usage.rollup     usage_counters reconciliation
 *   outbox    (relay)          outbox_events -> Centrifugo / BullMQ
 *   scheduler (timers)         channel health + resubscribe, usage rollups, stale-job sweeper, WhatsApp template sync
 * Every job sets the tenant context from payload.workspaceId (withWorkspace). GET /health for container probes.
 */
import { createServer, type Server } from "node:http";
import { Worker, type Job, type Processor } from "bullmq";
import { WORKER_ROLE_QUEUES, WorkerRole, type QueueName } from "@ecom/contracts";
import { closeDb, createDb, pingDb } from "@ecom/db";
import { createKeyRing, createLogger, loadEnv, parseWorkerRoles, runWithLogContext, workerEnvSchema } from "@ecom/shared";
import type { WorkerContext } from "./context.js";
import { bullPrefix, QueueProducer } from "./lib/queues.js";
import { RateLimiter } from "./lib/rate-limit.js";
import { RealtimePublisher } from "./lib/realtime.js";
import { createRedis } from "./lib/redis.js";
import { ObjectStorage } from "./lib/storage.js";
import { createAiPort } from "./ports/ai.binding.js";
import { createChannelsPort } from "./ports/channels.binding.js";
import { createAiReplyProcessor } from "./processors/ai-reply.js";
import { createInboundProcessor } from "./processors/inbound.js";
import { createKnowledgeProcessor } from "./processors/knowledge.js";
import { createMediaProcessor } from "./processors/media.js";
import { createOutboundProcessor } from "./processors/outbound.js";
import { OutboxRelay } from "./processors/outbox.js";
import { createPlaybookProcessor } from "./processors/playbook.js";
import { createUsageRollupProcessor } from "./processors/usage-rollup.js";
import { Scheduler } from "./scheduler/scheduler.js";

const SHUTDOWN_TIMEOUT_MS = 30_000;

const env = loadEnv(workerEnvSchema);
const log = createLogger({ service: "worker", level: env.LOG_LEVEL, pretty: env.LOG_PRETTY, version: env.APP_VERSION });
const roles = parseWorkerRoles(env.WORKER_ROLES, WorkerRole.options);

const db = createDb({ url: env.DATABASE_URL, max: env.DATABASE_POOL_MAX, statementTimeoutMs: env.DATABASE_STATEMENT_TIMEOUT_MS, appName: "ecom-worker" });
const redis = createRedis(env.REDIS_URL, "ecom-worker", log);
const producerConnection = createRedis(env.REDIS_URL, "ecom-worker-producer", log, { forBullmq: true });
const prefix = bullPrefix(env.REDIS_PREFIX);
const storage = new ObjectStorage(env);

const ctx: WorkerContext = {
  env,
  log,
  db,
  redis,
  prefix: env.REDIS_PREFIX,
  producer: new QueueProducer(producerConnection, prefix),
  realtime: new RealtimePublisher(env.CENTRIFUGO_API_URL, env.CENTRIFUGO_API_KEY, log),
  storage,
  keyRing: createKeyRing(env.APP_ENCRYPTION_KEY, env.APP_ENCRYPTION_KEY_PREVIOUS),
  limiter: new RateLimiter(redis, env.REDIS_PREFIX),
  channels: createChannelsPort(env, log),
  ai: createAiPort(db, env, log),
};

/* --------------------------------- processors --------------------------------- */

type AnyProcessor = (job: Job, token?: string) => Promise<unknown>;

const factories: Record<QueueName, () => AnyProcessor> = {
  "inbound.event": () => createInboundProcessor(ctx),
  "outbound.send": () => createOutboundProcessor(ctx),
  "ai.reply": () => createAiReplyProcessor(ctx),
  "media.rehost": () => createMediaProcessor(ctx),
  "playbook.run": () => createPlaybookProcessor(ctx),
  "knowledge.embed": () => createKnowledgeProcessor(ctx),
  "usage.rollup": () => createUsageRollupProcessor(ctx),
};

/** Per-queue concurrency: LLM / embedding work is heavier than DB-only processing. */
function concurrencyFor(queue: QueueName): number {
  const base = env.WORKER_CONCURRENCY;
  switch (queue) {
    case "knowledge.embed":
      return Math.max(1, Math.min(base, 3));
    case "media.rehost":
      return Math.max(1, Math.min(base, 5));
    case "usage.rollup":
      return 1;
    default:
      return base;
  }
}

function instrument(queue: QueueName, fn: AnyProcessor): Processor {
  return (job, token) => {
    const data = job.data as { workspaceId?: string } | undefined;
    return runWithLogContext({ jobId: job.id, queue, workspaceId: data?.workspaceId }, async () => {
      const started = performance.now();
      const result = await fn(job, token);
      log.debug({ ms: Math.round(performance.now() - started), attempt: job.attemptsMade + 1, result }, "job done");
      return result;
    });
  };
}

const workers: Worker[] = [];
const queues = [...new Set(roles.flatMap((r) => WORKER_ROLE_QUEUES[r]))];
for (const queue of queues) {
  const worker = new Worker(queue, instrument(queue, factories[queue]()), {
    connection: createRedis(env.REDIS_URL, `ecom-worker-${queue}`, log, { forBullmq: true }),
    prefix,
    concurrency: concurrencyFor(queue),
    // AI turns and PDF embedding can run for a while; keep the lock alive well past the slowest step.
    lockDuration: queue === "ai.reply" || queue === "knowledge.embed" ? 120_000 : 30_000,
    autorun: true,
  });
  worker.on("failed", (job, err) => {
    const final = job ? job.attemptsMade >= (job.opts.attempts ?? 1) : true;
    log[final ? "error" : "warn"]({ queue, jobId: job?.id, attempt: job?.attemptsMade, final, err: err.message }, "job failed");
  });
  worker.on("error", (err) => log.error({ queue, err: err.message }, "worker error"));
  workers.push(worker);
}

const relay = roles.includes("outbox") ? new OutboxRelay(ctx) : null;
relay?.start();
const scheduler = roles.includes("scheduler") ? new Scheduler(ctx) : null;
scheduler?.start();

log.info({ roles, queues, concurrency: env.WORKER_CONCURRENCY }, "worker started");

/* ----------------------------------- health ----------------------------------- */

let shuttingDown = false;

async function healthReport(): Promise<{ ok: boolean; body: Record<string, unknown> }> {
  const checks: Record<string, unknown> = {};
  let ok = !shuttingDown;
  try {
    checks.dbMs = await pingDb(db);
  } catch (err) {
    ok = false;
    checks.db = (err as Error).message;
  }
  try {
    const t = performance.now();
    await redis.ping();
    checks.redisMs = Math.round(performance.now() - t);
  } catch (err) {
    ok = false;
    checks.redis = (err as Error).message;
  }
  const stopped = workers.filter((w) => !w.isRunning()).map((w) => w.name);
  if (stopped.length) {
    ok = false;
    checks.stoppedWorkers = stopped;
  }
  if (relay) {
    const last = relay.lastRunAt?.getTime() ?? 0;
    checks.outboxLagMs = last ? Date.now() - last : null;
    // The relay ticks every ~250ms; a minute of silence means it is stuck.
    if (last && Date.now() - last > 60_000) ok = false;
  }
  if (scheduler) checks.scheduler = Object.fromEntries([...scheduler.lastRun].map(([k, v]) => [k, v.toISOString()]));
  return { ok, body: { status: ok ? "ok" : "degraded", service: "worker", version: env.APP_VERSION, roles, queues, ...checks } };
}

const server: Server = createServer((req, res) => {
  if (req.method === "GET" && (req.url === "/health" || req.url === "/healthz")) {
    healthReport()
      .then(({ ok, body }) => {
        res.writeHead(ok ? 200 : 503, { "content-type": "application/json", "cache-control": "no-store" });
        res.end(JSON.stringify(body));
      })
      .catch((err: Error) => {
        res.writeHead(503, { "content-type": "application/json" });
        res.end(JSON.stringify({ status: "error", error: err.message }));
      });
    return;
  }
  res.writeHead(404).end();
});
server.listen(env.WORKER_HEALTH_PORT, () => log.info({ port: env.WORKER_HEALTH_PORT }, "health endpoint listening"));

/* ---------------------------------- shutdown ---------------------------------- */

async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  log.info({ signal }, "shutting down: finishing active jobs");
  const force = setTimeout(() => {
    log.error("shutdown timed out; exiting");
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);
  force.unref();

  try {
    // Stop taking new work; active jobs run to completion.
    await Promise.allSettled(workers.map((w) => w.close()));
    await Promise.allSettled([relay?.stop(), scheduler?.stop()]);
    await ctx.producer.close();
    await Promise.allSettled([redis.quit(), producerConnection.quit()]);
    await closeDb(db);
    storage.destroy();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    log.info("shutdown complete");
    process.exit(0);
  } catch (err) {
    log.error({ err: (err as Error).message }, "shutdown failed");
    process.exit(1);
  }
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("unhandledRejection", (reason) => log.error({ err: reason instanceof Error ? reason.message : String(reason) }, "unhandled rejection"));
process.on("uncaughtException", (err) => {
  log.fatal({ err: err.message, stack: err.stack }, "uncaught exception");
  void shutdown("uncaughtException");
});
