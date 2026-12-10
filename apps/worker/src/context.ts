import type { Redis } from "ioredis";
import type { Database } from "@ecom/db";
import type { KeyRing, Logger, WorkerEnv } from "@ecom/shared";
import type { QueueProducer } from "./lib/queues.js";
import type { RateLimiter } from "./lib/rate-limit.js";
import type { RealtimePublisher } from "./lib/realtime.js";
import type { ObjectStorage } from "./lib/storage.js";
import type { AiPort } from "./ports/ai.js";
import type { ChannelsPort } from "./ports/channels.js";

/** Shared dependencies handed to every processor. */
export interface WorkerContext {
  env: WorkerEnv;
  log: Logger;
  db: Database;
  /** General-purpose Redis (cache, locks, rate limits). */
  redis: Redis;
  /** REDIS_PREFIX (cache keys); BullMQ uses `${prefix}:bull`. */
  prefix: string;
  producer: QueueProducer;
  realtime: RealtimePublisher;
  storage: ObjectStorage;
  keyRing: KeyRing;
  limiter: RateLimiter;
  channels: ChannelsPort;
  ai: AiPort;
}
