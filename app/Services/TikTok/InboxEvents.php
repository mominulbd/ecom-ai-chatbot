<?php

declare(strict_types=1);

namespace App\Services\TikTok;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Fires INBOX's broadcast events (App\Events\Inbox\*) after commit when they exist, without hard dependencies on a
 * domain that is built in parallel. Broadcast failures are logged, never thrown.
 */
final class InboxEvents
{
    public static function fire(string $event, object $model): void
    {
        $class = 'App\\Events\\Inbox\\'.$event;
        if (! class_exists($class)) {
            return;
        }

        DB::afterCommit(static function () use ($class, $model): void {
            try {
                event(new $class($model));
            } catch (Throwable $e) {
                Log::warning('tiktok.broadcast_failed', ['event' => $class, 'error' => $e->getMessage()]);
            }
        });
    }
}
