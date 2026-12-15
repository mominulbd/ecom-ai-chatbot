<?php

declare(strict_types=1);

namespace App\Services\Platform;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Every-minute scheduled callback (routes/console.php): writes the scheduler heartbeat shown on
 * Admin → System health, then records one health sample per service (uptime 30 d, 90-day bar, sparklines).
 */
final class SchedulerHeartbeat
{
    public const string KEY = 'system-health:scheduler:last-beat';

    public function __construct(
        private readonly SystemHealth $health,
        private readonly HealthHistory $history,
    ) {}

    public function __invoke(): void
    {
        try {
            Cache::forever(self::KEY, now()->getTimestamp());
        } catch (Throwable $e) {
            Log::warning('Scheduler heartbeat could not be written', ['error' => $e->getMessage()]);
        }

        try {
            $this->history->record($this->health->snapshot(refresh: true));
        } catch (Throwable $e) {
            Log::warning('System health sample failed', ['error' => $e->getMessage()]);
        }
    }
}
