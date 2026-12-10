/**
 * pino logger with automatic request/job context (workspaceId, userId, traceId) via AsyncLocalStorage.
 *
 *   const log = createLogger({ service: "api" });
 *   runWithLogContext({ traceId, workspaceId }, () => log.info("hello")); // fields added automatically
 *
 * Secrets are redacted (tokens, cookies, passwords, authorization headers).
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { pino, type Logger, type LoggerOptions } from "pino";

export type { Logger };

export interface LogContext {
  traceId?: string;
  requestId?: string;
  workspaceId?: string;
  userId?: string;
  jobId?: string;
  queue?: string;
  impersonationId?: string;
  [key: string]: unknown;
}

const storage = new AsyncLocalStorage<LogContext>();

/** Runs fn with a log context; nested calls merge with the outer context. */
export function runWithLogContext<T>(ctx: LogContext, fn: () => T): T {
  const parent = storage.getStore();
  return storage.run(parent ? { ...parent, ...ctx } : { ...ctx }, fn);
}

/** Mutates the current context (e.g. after the auth guard resolves the workspace). No-op outside a context. */
export function setLogContext(patch: Partial<LogContext>): void {
  const store = storage.getStore();
  if (store) Object.assign(store, patch);
}

export function getLogContext(): LogContext | undefined {
  return storage.getStore();
}

export const REDACT_PATHS = [
  "password",
  "*.password",
  "token",
  "*.token",
  "accessToken",
  "*.accessToken",
  "*.access_token",
  "refreshToken",
  "*.refreshToken",
  "encryptedToken",
  "*.encryptedToken",
  "secret",
  "*.secret",
  "*.apiKey",
  "*.api_key",
  "req.headers.authorization",
  "req.headers.cookie",
  "req.headers['x-hub-signature-256']",
  'res.headers["set-cookie"]',
  "headers.authorization",
  "headers.cookie",
];

export interface CreateLoggerOptions {
  service: string;
  level?: string;
  pretty?: boolean;
  version?: string;
  base?: Record<string, unknown>;
}

export function createLogger(opts: CreateLoggerOptions): Logger {
  const options: LoggerOptions = {
    level: opts.level ?? process.env.LOG_LEVEL ?? "info",
    base: { service: opts.service, version: opts.version ?? process.env.APP_VERSION ?? "dev", ...opts.base },
    redact: { paths: REDACT_PATHS, censor: "[redacted]" },
    timestamp: pino.stdTimeFunctions.isoTime,
    formatters: {
      level: (label) => ({ level: label }),
    },
    mixin() {
      const ctx = storage.getStore();
      if (!ctx) return {};
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(ctx)) if (v !== undefined) out[k] = v;
      return out;
    },
  };
  const pretty = opts.pretty ?? (process.env.LOG_PRETTY === "true" || process.env.LOG_PRETTY === "1");
  if (pretty) {
    options.transport = {
      target: "pino-pretty",
      options: { colorize: true, translateTime: "SYS:HH:MM:ss.l", ignore: "pid,hostname,service,version" },
    };
  }
  return pino(options);
}

/** Masks a phone/email for logs: 01712345678 -> 017*****678. */
export function maskPii(value: string | null | undefined): string | null {
  if (!value) return null;
  if (value.includes("@")) {
    const [user, domain] = value.split("@");
    return `${(user ?? "").slice(0, 2)}***@${domain ?? ""}`;
  }
  if (value.length <= 6) return "***";
  return `${value.slice(0, 3)}${"*".repeat(Math.max(3, value.length - 6))}${value.slice(-3)}`;
}
