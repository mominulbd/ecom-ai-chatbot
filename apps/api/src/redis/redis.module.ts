import { Global, Inject, Module, type OnApplicationShutdown } from "@nestjs/common";
import { Redis } from "ioredis";
import { getApiEnv, getAppLogger } from "../config/config.module.js";

/** Injection token for the shared ioredis client (cache, locks, rate limits, test-lab sessions). */
export const REDIS = Symbol("REDIS");

export function createRedis(connectionName: string, opts: { forBullmq?: boolean } = {}): Redis {
  const env = getApiEnv();
  const client = new Redis(env.REDIS_URL, {
    connectionName,
    lazyConnect: false,
    // BullMQ requires null for blocking connections; harmless for queues.
    maxRetriesPerRequest: opts.forBullmq ? null : 3,
    enableReadyCheck: true,
  });
  client.on("error", (err: Error) => getAppLogger().warn({ err: err.message, connectionName }, "redis error"));
  return client;
}

/**
 * Global Redis module.
 *   constructor(@Inject(REDIS) private readonly redis: Redis) {}
 * Keys must be prefixed with `${env.REDIS_PREFIX}:` (see CONVENTIONS.md).
 */
@Global()
@Module({
  providers: [{ provide: REDIS, useFactory: () => createRedis("ecom-api") }],
  exports: [REDIS],
})
export class RedisModule implements OnApplicationShutdown {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async onApplicationShutdown(): Promise<void> {
    await this.redis.quit().catch(() => undefined);
  }
}
