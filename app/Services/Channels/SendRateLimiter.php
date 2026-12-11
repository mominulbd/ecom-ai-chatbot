<?php

declare(strict_types=1);

namespace App\Services\Channels;

use Illuminate\Support\Facades\Cache;

/**
 * Per-account token buckets for outbound Graph calls (legacy lib/rate-limit.ts SEND_BUCKETS), shared by every
 * worker through the cache store (Redis in production). `acquire()` returns 0 when a token was taken, else the
 * seconds to wait before retrying (callers `release()` the job with that delay).
 */
class SendRateLimiter
{
    /** bucket => [capacity, refill per second] */
    public const array BUCKETS = [
        'messenger' => [20, 10.0],
        'instagram' => [10, 3.0],
        'whatsapp' => [40, 40.0],
        'comment_reply' => [5, 1.0],
        'private_reply' => [10, 0.2],
    ];

    public function acquire(string $bucket, string $accountKey): int
    {
        [$capacity, $rate] = self::BUCKETS[$bucket] ?? [10, 1.0];
        $key = "channels:rl:{$bucket}:{$accountKey}";

        return (int) Cache::lock($key.':lock', 5)->block(2, function () use ($key, $capacity, $rate): int {
            $now = microtime(true);
            /** @var array{tokens: float, at: float}|null $state */
            $state = Cache::get($key);
            $tokens = $state === null ? (float) $capacity : min((float) $capacity, $state['tokens'] + ($now - $state['at']) * $rate);
            if ($tokens >= 1.0) {
                Cache::put($key, ['tokens' => $tokens - 1.0, 'at' => $now], 3600);

                return 0;
            }
            Cache::put($key, ['tokens' => $tokens, 'at' => $now], 3600);

            return max(1, (int) ceil((1.0 - $tokens) / $rate));
        });
    }
}
