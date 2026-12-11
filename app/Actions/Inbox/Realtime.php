<?php

declare(strict_types=1);

namespace App\Actions\Inbox;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Fires inbox broadcast events after the surrounding transaction commits. A Reverb outage is logged,
 * never turned into a failed request (the clients resync on their next load).
 */
final class Realtime
{
    public static function dispatch(object ...$events): void
    {
        foreach ($events as $event) {
            DB::afterCommit(static function () use ($event): void {
                try {
                    event($event);
                } catch (Throwable $e) {
                    Log::warning('inbox.broadcast_failed', ['event' => $event::class, 'error' => $e->getMessage()]);
                }
            });
        }
    }
}
