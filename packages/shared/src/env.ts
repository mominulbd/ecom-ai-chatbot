/**
 * Environment parsing with zod. Each app loads only the subset it needs:
 *
 *   const env = loadEnv(apiEnvSchema);       // apps/api
 *   const env = loadEnv(ingestEnvSchema);    // apps/ingest
 *   const env = loadEnv(workerEnvSchema);    // apps/worker
 *   const env = loadEnv(dbScriptEnvSchema);  // packages/db scripts
 *
 * All variables are documented in /.env.example. Never read process.env directly elsewhere.
 */
import { z } from "zod";

const bool = z
  .union([z.boolean(), z.string()])
  .transform((v) => (typeof v === "boolean" ? v : ["1", "true", "yes", "on"].includes(v.toLowerCase())));

const csv = z
  .string()
  .default("")
  .transform((v) =>
    v
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  );

/** 32-byte key, base64 (std or url) encoded. */
const key32 = z.string().refine((v) => {
  try {
    return Buffer.from(v, "base64").length === 32;
  } catch {
    return false;
  }
}, "must be 32 bytes, base64 encoded (openssl rand -base64 32)");

/* --------------------------------- fragments -------------------------------- */

export const coreEnv = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  /** Pretty logs (dev only). */
  LOG_PRETTY: bool.default(false),
  /** Release identifier (git sha) injected by CI. */
  APP_VERSION: z.string().default("dev"),
});

export const dbEnv = z.object({
  /** Runtime connection: non-superuser role subject to RLS (e.g. ecom_app). */
  DATABASE_URL: z.url(),
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
  /** Statement timeout for runtime queries, ms. */
  DATABASE_STATEMENT_TIMEOUT_MS: z.coerce.number().int().min(0).default(15_000),
});

export const dbScriptEnv = z.object({
  /** Owner / migrator connection used by migrate + seed (bypasses RLS). Falls back to DATABASE_URL. */
  DATABASE_MIGRATION_URL: z.url().optional(),
  /** Runtime role granted DML on all tables after migrations. */
  DB_APP_ROLE: z.string().regex(/^[a-z_][a-z0-9_]*$/).default("ecom_app"),
});

export const redisEnv = z.object({
  REDIS_URL: z.url().default("redis://localhost:6379"),
  /** Key prefix for BullMQ + cache (lets several environments share one Redis). */
  REDIS_PREFIX: z.string().default("ecom"),
});

export const cryptoEnv = z.object({
  /** Master key (KEK) for AES-256-GCM envelope encryption of channel tokens and secrets. */
  APP_ENCRYPTION_KEY: key32,
  /** Previous master key during rotation (decrypt only). */
  APP_ENCRYPTION_KEY_PREVIOUS: key32.optional(),
});

export const urlsEnv = z.object({
  /** Public origin of the web app (also the Better Auth base URL: /api/auth is proxied/routed to the API). */
  APP_URL: z.url().default("http://localhost:3000"),
  /** Public origin of the admin console (same app, admin. subdomain in prod). */
  ADMIN_URL: z.url().optional(),
  /** Public origin serving /api/v1 (same as APP_URL when Caddy routes /api/* to the API). */
  API_PUBLIC_URL: z.url().default("http://localhost:3000"),
  /** Public origin of the ingest service (Meta webhook callback base). */
  INGEST_PUBLIC_URL: z.url().default("http://localhost:4100"),
});

export const metaEnv = z.object({
  META_APP_ID: z.string().default(""),
  META_APP_SECRET: z.string().default(""),
  /** Second secret accepted during app-secret rotation. */
  META_APP_SECRET_PREVIOUS: z.string().optional(),
  META_GRAPH_VERSION: z.string().regex(/^v\d+\.\d+$/).default("v24.0"),
  META_WEBHOOK_VERIFY_TOKEN: z.string().default(""),
  /** Facebook Login for Business configuration id (Pages + comments). */
  META_FLB_CONFIG_ID: z.string().default(""),
  /** WhatsApp Embedded Signup configuration id. */
  META_WA_ES_CONFIG_ID: z.string().default(""),
  /** Instagram API with Instagram Login app credentials. */
  INSTAGRAM_APP_ID: z.string().default(""),
  INSTAGRAM_APP_SECRET: z.string().default(""),
});

export const centrifugoEnv = z.object({
  /** Internal HTTP API base, e.g. http://centrifugo:8000/api */
  CENTRIFUGO_API_URL: z.url().default("http://localhost:8000/api"),
  CENTRIFUGO_API_KEY: z.string().default(""),
  /** HMAC secret shared with Centrifugo (client.token.hmac_secret_key). */
  CENTRIFUGO_TOKEN_HMAC_SECRET: z.string().min(16).default("dev-centrifugo-hmac-secret-change-me"),
  /** Public websocket URL given to browsers. */
  CENTRIFUGO_PUBLIC_URL: z.string().default("ws://localhost:8000/connection/websocket"),
  CENTRIFUGO_TOKEN_TTL_SEC: z.coerce.number().int().min(60).max(3600).default(600),
});

export const s3Env = z.object({
  /** S3-compatible endpoint: MinIO in dev, Cloudflare R2 in prod (https://<account>.r2.cloudflarestorage.com). */
  S3_ENDPOINT: z.url().default("http://localhost:9000"),
  S3_REGION: z.string().default("auto"),
  S3_BUCKET: z.string().default("ecom-media"),
  S3_ACCESS_KEY_ID: z.string().default("minioadmin"),
  S3_SECRET_ACCESS_KEY: z.string().default("minioadmin"),
  S3_FORCE_PATH_STYLE: bool.default(true),
  /** Optional public/CDN base URL for public assets (product images). Private assets use signed URLs. */
  S3_PUBLIC_URL: z.string().optional(),
});

export const aiEnv = z.object({
  AI_DEFAULT_PROVIDER: z.enum(["openai", "anthropic", "google"]).default("openai"),
  OPENAI_API_KEY: z.string().default(""),
  ANTHROPIC_API_KEY: z.string().default(""),
  GOOGLE_GENERATIVE_AI_API_KEY: z.string().default(""),
  /** Model ids per tier (provider:model). */
  AI_MODEL_STANDARD: z.string().default("openai:gpt-5-mini"),
  AI_MODEL_PRO: z.string().default("openai:gpt-5"),
  AI_MODEL_SMALL: z.string().default("openai:gpt-5-nano"),
  AI_MODEL_FALLBACK: z.string().default("anthropic:claude-haiku-4-5"),
  AI_EMBEDDING_MODEL: z.string().default("openai:text-embedding-3-small"),
  AI_TRANSCRIBE_MODEL: z.string().default("openai:gpt-4o-mini-transcribe"),
  AI_REQUEST_TIMEOUT_MS: z.coerce.number().int().default(30_000),
  /** USD -> BDT conversion for cost reporting. */
  USD_TO_BDT_RATE: z.coerce.number().positive().default(122),
});

export const authEnv = z.object({
  BETTER_AUTH_SECRET: z.string().min(32, "BETTER_AUTH_SECRET must be at least 32 chars"),
  /** Base URL Better Auth uses for callbacks; defaults to APP_URL. */
  BETTER_AUTH_URL: z.url().optional(),
  GOOGLE_CLIENT_ID: z.string().default(""),
  GOOGLE_CLIENT_SECRET: z.string().default(""),
  /** Cookie domain for cross-subdomain sessions (e.g. .ecomaichat.com). Empty = host-only. */
  COOKIE_DOMAIN: z.string().optional(),
  SESSION_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(30),
});

export const emailEnv = z.object({
  /** "log" prints emails to the logger (dev); "smtp" sends via SMTP_URL. */
  EMAIL_TRANSPORT: z.enum(["log", "smtp"]).default("log"),
  SMTP_URL: z.string().optional(),
  EMAIL_FROM: z.string().default("Ecom AI Chat <no-reply@localhost>"),
});

/* ------------------------------- per-app schemas ---------------------------- */

export const apiEnvSchema = coreEnv
  .extend(dbEnv.shape)
  .extend(redisEnv.shape)
  .extend(cryptoEnv.shape)
  .extend(urlsEnv.shape)
  .extend(metaEnv.shape)
  .extend(centrifugoEnv.shape)
  .extend(s3Env.shape)
  .extend(aiEnv.shape)
  .extend(authEnv.shape)
  .extend(emailEnv.shape)
  .extend({
    API_HOST: z.string().default("0.0.0.0"),
    API_PORT: z.coerce.number().int().default(4000),
    /** Extra allowed CORS origins (comma separated). APP_URL and ADMIN_URL are always allowed. */
    CORS_ORIGINS: csv,
    /** Trust X-Forwarded-* from Caddy. */
    TRUST_PROXY: bool.default(true),
    /** Max upload size for multipart endpoints (CSV import), bytes. */
    UPLOAD_MAX_BYTES: z.coerce.number().int().default(5 * 1024 * 1024),
    /** Rolling 7-day WhatsApp Embedded Signup cap shown in the admin overview (Meta Tech Provider default 10). */
    WHATSAPP_SIGNUP_WEEKLY_CAP: z.coerce.number().int().min(1).default(10),
  });
export type ApiEnv = z.infer<typeof apiEnvSchema>;

export const ingestEnvSchema = coreEnv
  .extend(dbEnv.shape)
  .extend(redisEnv.shape)
  .extend(metaEnv.shape)
  .extend({
    INGEST_HOST: z.string().default("0.0.0.0"),
    INGEST_PORT: z.coerce.number().int().default(4100),
    /** Max webhook body size, bytes. */
    INGEST_BODY_LIMIT: z.coerce.number().int().default(1024 * 1024),
  });
export type IngestEnv = z.infer<typeof ingestEnvSchema>;

export const workerEnvSchema = coreEnv
  .extend(dbEnv.shape)
  .extend(redisEnv.shape)
  .extend(cryptoEnv.shape)
  .extend(urlsEnv.shape)
  .extend(metaEnv.shape)
  .extend(centrifugoEnv.shape)
  .extend(s3Env.shape)
  .extend(aiEnv.shape)
  .extend(emailEnv.shape)
  .extend({
    /** Comma-separated roles this process runs (see WorkerRole in contracts). "all" = every role. */
    WORKER_ROLES: z.string().default("all"),
    WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(200).default(10),
    /** Health endpoint port for container probes. */
    WORKER_HEALTH_PORT: z.coerce.number().int().default(4200),
  });
export type WorkerEnv = z.infer<typeof workerEnvSchema>;

export const dbScriptEnvSchema = coreEnv
  .extend(dbEnv.shape)
  .extend(dbScriptEnv.shape)
  .extend({
    SEED_SUPERADMIN_EMAIL: z.email().default("admin@ecomaichat.local"),
    SEED_SUPERADMIN_PASSWORD: z.string().min(8).default("ChangeMe!2027"),
    SEED_SUPERADMIN_NAME: z.string().default("Platform Admin"),
    SEED_DEMO_PASSWORD: z.string().min(8).default("demo12345"),
  });
export type DbScriptEnv = z.infer<typeof dbScriptEnvSchema>;

/* ---------------------------------- loader ---------------------------------- */

export class EnvValidationError extends Error {
  constructor(readonly issues: string[]) {
    super(`Invalid environment:\n  - ${issues.join("\n  - ")}`);
    this.name = "EnvValidationError";
  }
}

/**
 * Parses the environment against a schema. Empty strings are treated as unset so that
 * `FOO=` in .env falls back to defaults. Throws EnvValidationError listing every problem.
 */
export function loadEnv<S extends z.ZodType>(schema: S, source: Record<string, string | undefined> = process.env): z.infer<S> {
  const cleaned: Record<string, string> = {};
  for (const [k, v] of Object.entries(source)) {
    if (v !== undefined && v !== "") cleaned[k] = v;
  }
  const result = schema.safeParse(cleaned);
  if (!result.success) {
    throw new EnvValidationError(result.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`));
  }
  return result.data;
}

/** Splits WORKER_ROLES into a list ("all" expands to every given role). */
export function parseWorkerRoles<R extends string>(value: string, all: readonly R[]): R[] {
  const list = value
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (list.includes("all")) return [...all];
  const unknown = list.filter((r) => !all.includes(r as R));
  if (unknown.length) throw new EnvValidationError([`WORKER_ROLES: unknown role(s) ${unknown.join(", ")}`]);
  return list as R[];
}
