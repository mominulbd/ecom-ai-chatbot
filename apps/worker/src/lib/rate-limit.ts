import type { Redis } from "ioredis";
import type { ChannelType } from "@ecom/contracts";

/**
 * Redis token bucket (atomic Lua). Returns 0 when a token was taken, otherwise the ms to wait.
 * KEYS[1] bucket key. ARGV: capacity, refill per second, now ms, cost.
 */
const TOKEN_BUCKET_LUA = `
local key = KEYS[1]
local capacity = tonumber(ARGV[1])
local rate = tonumber(ARGV[2])
local now = tonumber(ARGV[3])
local cost = tonumber(ARGV[4])
local data = redis.call('HMGET', key, 'tokens', 'ts')
local tokens = tonumber(data[1])
local ts = tonumber(data[2])
if tokens == nil then tokens = capacity; ts = now end
local elapsed = math.max(0, now - ts)
tokens = math.min(capacity, tokens + (elapsed * rate / 1000))
local wait = 0
if tokens >= cost then
  tokens = tokens - cost
else
  wait = math.ceil((cost - tokens) * 1000 / rate)
end
redis.call('HSET', key, 'tokens', tokens, 'ts', now)
redis.call('PEXPIRE', key, math.ceil(capacity * 1000 / rate) + 60000)
return wait
`;

export interface BucketSpec {
  /** Burst size. */
  capacity: number;
  /** Sustained rate (tokens per second). */
  perSecond: number;
}

/**
 * Per-destination send budgets (conservative defaults, research/03 §6, research/05 §1.5):
 * - Messenger Send API: per Page; keep well below BUC limits.
 * - Instagram: per IG account (private replies 750/hour).
 * - WhatsApp Cloud API: 80 mps per phone number by default.
 * - Comment public replies: low and steady to avoid spam detection.
 */
export const SEND_BUCKETS: Record<ChannelType | "comment_reply" | "private_reply", BucketSpec> = {
  messenger: { capacity: 20, perSecond: 10 },
  instagram: { capacity: 10, perSecond: 3 },
  whatsapp: { capacity: 40, perSecond: 40 },
  fb_comments: { capacity: 5, perSecond: 1 },
  comment_reply: { capacity: 5, perSecond: 1 },
  /** 750/hour ≈ 0.2/s. */
  private_reply: { capacity: 10, perSecond: 0.2 },
};

export class RateLimiter {
  constructor(
    private readonly redis: Redis,
    private readonly prefix: string,
  ) {}

  /** Takes one token; returns 0 if allowed, else the delay in ms before the next token is available. */
  async take(bucket: string, spec: BucketSpec, cost = 1): Promise<number> {
    const res = await this.redis.eval(
      TOKEN_BUCKET_LUA,
      1,
      `${this.prefix}:rl:${bucket}`,
      String(spec.capacity),
      String(spec.perSecond),
      String(Date.now()),
      String(cost),
    );
    return Number(res) || 0;
  }

  /** Pauses a destination after a provider throttle error (all sends to it wait). */
  async pause(bucket: string, ms: number): Promise<void> {
    await this.redis.set(`${this.prefix}:rl:pause:${bucket}`, "1", "PX", Math.max(1_000, Math.round(ms)));
  }

  /** Remaining pause in ms (0 = not paused). */
  async pausedFor(bucket: string): Promise<number> {
    const ttl = await this.redis.pttl(`${this.prefix}:rl:pause:${bucket}`);
    return ttl > 0 ? ttl : 0;
  }
}

/** Adds ±20% jitter so delayed jobs don't stampede when a bucket refills. */
export function jitter(ms: number): number {
  return Math.round(ms * (0.8 + Math.random() * 0.4));
}
