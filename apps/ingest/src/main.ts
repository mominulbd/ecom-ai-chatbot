/**
 * apps/ingest — Meta webhook receiver. See app.ts for the request flow.
 */
import { closeDb } from "@ecom/db";
import { createLogger, ingestEnvSchema, loadEnv } from "@ecom/shared";
import { buildApp } from "./app.js";
import { createIngestDb, createInboundQueue, createWebhookStore } from "./deps.js";

const env = loadEnv(ingestEnvSchema);
const log = createLogger({ service: "ingest", level: env.LOG_LEVEL, pretty: env.LOG_PRETTY, version: env.APP_VERSION });

if (!env.META_APP_SECRET) log.warn("META_APP_SECRET is empty: every webhook POST will be rejected (401)");
if (!env.META_WEBHOOK_VERIFY_TOKEN) log.warn("META_WEBHOOK_VERIFY_TOKEN is empty: the verification handshake will be rejected (403)");

const db = createIngestDb(env);
const inbound = createInboundQueue(env);

const app = buildApp({
  config: {
    verifyToken: env.META_WEBHOOK_VERIFY_TOKEN,
    appSecrets: [env.META_APP_SECRET, env.META_APP_SECRET_PREVIOUS, env.INSTAGRAM_APP_SECRET],
    bodyLimit: env.INGEST_BODY_LIMIT,
    version: env.APP_VERSION,
  },
  log,
  store: createWebhookStore(db),
  queue: inbound.queue,
});

let closing = false;
const shutdown = async (signal: string) => {
  if (closing) return;
  closing = true;
  log.info({ signal }, "shutting down");
  try {
    await app.close();
    await inbound.close();
    await closeDb(db);
  } finally {
    process.exit(0);
  }
};
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));

try {
  await app.listen({ host: env.INGEST_HOST, port: env.INGEST_PORT });
} catch (err) {
  log.fatal({ err }, "ingest failed to start");
  process.exit(1);
}
