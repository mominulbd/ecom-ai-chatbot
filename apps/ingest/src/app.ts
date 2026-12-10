/**
 * Meta webhook receiver (research/10 §4):
 *   GET  /webhooks/meta   hub.challenge verification handshake (timing-safe verify token compare)
 *   POST /webhooks/meta   X-Hub-Signature-256 over the RAW body -> INSERT webhook_events (dedupe) -> enqueue
 *                         inbound.event -> 200. No tenant lookups, no Graph calls: p99 well under 200 ms.
 *   GET  /health, /healthz
 * DB/Redis failures return 5xx so Meta retries (it retries for hours; WhatsApp up to 7 days).
 */
import Fastify, { type FastifyBaseLogger, type FastifyInstance, type FastifyReply, type FastifyRequest } from "fastify";
import type { Logger } from "@ecom/shared";
import { sha256Hex, timingSafeEqualStr, verifyMetaSignature } from "@ecom/shared/crypto";
import { providerForObject } from "@ecom/channels";
import type { WebhookProvider } from "@ecom/contracts";

export interface StoredWebhook {
  id: string;
  /** False when this exact body was already stored (redelivery). */
  inserted: boolean;
  /** Current status of the stored row. */
  status: string;
}

export interface WebhookStore {
  insert(row: { provider: WebhookProvider; object: string; dedupeKey: string; body: unknown }): Promise<StoredWebhook>;
  ping(): Promise<number>;
}

export interface InboundQueue {
  enqueue(job: { webhookEventId: string; provider: WebhookProvider; receivedAt: string }): Promise<void>;
  ping(): Promise<number>;
}

export interface IngestConfig {
  verifyToken: string;
  /** App secrets accepted for X-Hub-Signature-256 (current, previous, Instagram app secret). */
  appSecrets: Array<string | undefined>;
  bodyLimit: number;
  version: string;
}

export interface IngestDeps {
  config: IngestConfig;
  log: Logger;
  store: WebhookStore;
  queue: InboundQueue;
}

declare module "fastify" {
  interface FastifyRequest {
    rawBody?: Buffer;
  }
}

export function buildApp({ config, log, store, queue }: IngestDeps): FastifyInstance {
  const app = Fastify({
    loggerInstance: log as unknown as FastifyBaseLogger,
    bodyLimit: config.bodyLimit,
    trustProxy: true,
    requestIdHeader: "x-request-id",
  });

  // Keep the exact bytes Meta signed: never re-serialize before verifying.
  app.removeAllContentTypeParsers();
  app.addContentTypeParser("*", { parseAs: "buffer" }, (_req, body, done) => done(null, body));

  const verifyHandler = async (req: FastifyRequest, reply: FastifyReply) => {
    const q = req.query as Record<string, string | undefined>;
    const mode = q["hub.mode"];
    const token = q["hub.verify_token"] ?? "";
    const challenge = q["hub.challenge"] ?? "";
    if (mode === "subscribe" && config.verifyToken && timingSafeEqualStr(token, config.verifyToken) && challenge) {
      return reply.code(200).type("text/plain").send(challenge);
    }
    req.log.warn({ mode }, "webhook verification rejected");
    return reply.code(403).type("text/plain").send("Forbidden");
  };

  const receiveHandler = async (req: FastifyRequest, reply: FastifyReply) => {
    const started = performance.now();
    const raw = Buffer.isBuffer(req.body) ? req.body : null;
    if (!raw || raw.length === 0) return reply.code(400).send({ error: "empty body" });

    const signature = req.headers["x-hub-signature-256"];
    if (!verifyMetaSignature(raw, typeof signature === "string" ? signature : undefined, config.appSecrets)) {
      req.log.warn({ ip: req.ip, hasSignature: Boolean(signature), bytes: raw.length }, "webhook signature invalid");
      return reply.code(401).send({ error: "invalid signature" });
    }

    let body: unknown;
    try {
      body = JSON.parse(raw.toString("utf8"));
    } catch {
      return reply.code(400).send({ error: "invalid json" });
    }
    const object = typeof body === "object" && body !== null ? (body as { object?: unknown }).object : undefined;
    const provider = providerForObject(object);
    if (!provider || typeof object !== "string") {
      req.log.info({ object }, "webhook object ignored");
      return reply.code(200).send("EVENT_RECEIVED");
    }

    const receivedAt = new Date().toISOString();
    const dedupeKey = sha256Hex(`${provider}:${raw.toString("utf8")}`);
    // Errors propagate -> 500 -> Meta retries.
    const stored = await store.insert({ provider, object, dedupeKey, body });
    // Enqueue new rows, and re-enqueue duplicates still in "received" (a previous attempt may have stored the
    // row but failed to enqueue). The jobId is the row id, so BullMQ ignores a job that already exists.
    if (stored.inserted || stored.status === "received") {
      await queue.enqueue({ webhookEventId: stored.id, provider, receivedAt });
    }
    log.info(
      { reqId: req.id, provider, webhookEventId: stored.id, duplicate: !stored.inserted, bytes: raw.length, ms: Math.round(performance.now() - started) },
      "webhook accepted",
    );
    return reply.code(200).type("text/plain").send("EVENT_RECEIVED");
  };

  // Route-level "warn": skip Fastify's per-request info logs on hot paths (we log one line per webhook).
  const quiet = { logLevel: "warn" as const };
  app.get("/webhooks/meta", quiet, verifyHandler);
  app.post("/webhooks/meta", quiet, receiveHandler);
  // Optional per-product callback URLs (App Dashboard may use one per product); same handling.
  app.get("/webhooks/meta/:product", quiet, verifyHandler);
  app.post("/webhooks/meta/:product", quiet, receiveHandler);

  const health = async (_req: FastifyRequest, reply: FastifyReply) => {
    const [db, redis] = await Promise.allSettled([store.ping(), queue.ping()]);
    const ok = db.status === "fulfilled" && redis.status === "fulfilled";
    return reply.code(ok ? 200 : 503).send({
      status: ok ? "ok" : "degraded",
      service: "ingest",
      version: config.version,
      checks: {
        db: db.status === "fulfilled" ? { ok: true, ms: db.value } : { ok: false },
        redis: redis.status === "fulfilled" ? { ok: true, ms: redis.value } : { ok: false },
      },
    });
  };
  app.get("/health", quiet, health);
  app.get("/healthz", quiet, health);

  app.setErrorHandler((err: Error & { statusCode?: number }, req, reply) => {
    const status = err.statusCode && err.statusCode >= 400 && err.statusCode < 500 ? err.statusCode : 500;
    if (status >= 500) req.log.error({ err }, "webhook handling failed");
    return reply.code(status).send({ error: status >= 500 ? "internal error" : err.message });
  });
  app.setNotFoundHandler((_req, reply) => reply.code(404).send({ error: "not found" }));

  return app;
}
