import { Redis } from "ioredis";
import type { Logger } from "@ecom/shared";

/**
 * Redis connections. BullMQ workers need `maxRetriesPerRequest: null` (blocking commands) and must not share a
 * connection with other workers, so `createRedis` is called once per Worker plus once for general use.
 */
export function createRedis(url: string, name: string, log: Logger, opts: { forBullmq?: boolean } = {}): Redis {
  const client = new Redis(url, {
    connectionName: name,
    lazyConnect: false,
    enableReadyCheck: true,
    maxRetriesPerRequest: opts.forBullmq ? null : 3,
    retryStrategy: (times) => Math.min(times * 200, 5_000),
  });
  client.on("error", (err: Error) => log.warn({ redis: name, err: err.message }, "redis error"));
  return client;
}

/** Prefixed cache key (REDIS_PREFIX lets several environments share one Redis). */
export function cacheKey(prefix: string, ...parts: string[]): string {
  return `${prefix}:w:${parts.join(":")}`;
}
