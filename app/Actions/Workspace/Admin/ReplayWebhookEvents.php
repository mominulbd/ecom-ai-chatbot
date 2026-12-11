<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Admin;

use App\Enums\ActorType;
use App\Enums\WebhookStatus;
use App\Models\WebhookEvent;
use App\Support\Audit;

/**
 * Replay (re-queue) or discard failed webhook events from the dead-letter queue.
 *
 * Replay resets the event to `received` and dispatches the channels ingest job
 * (App\Jobs\Channels\ProcessMetaEvent, owned by the channels feature) when it exists.
 */
final class ReplayWebhookEvents
{
    public const string INGEST_JOB = 'App\\Jobs\\Channels\\ProcessMetaEvent';

    /**
     * @param  list<string>  $ids
     * @return int number of events affected
     */
    public function handle(array $ids, bool $discard = false): int
    {
        $events = WebhookEvent::query()->whereIn('id', $ids)->where('status', WebhookStatus::Failed)->get();

        foreach ($events as $event) {
            if ($discard) {
                $event->forceFill(['status' => WebhookStatus::Ignored])->save();

                continue;
            }

            $event->forceFill(['status' => WebhookStatus::Received, 'error' => null])->save();

            if (class_exists(self::INGEST_JOB)) {
                dispatch(new (self::INGEST_JOB)($event->id));
            }
        }

        if ($events->isNotEmpty()) {
            Audit::record($discard ? 'admin.webhooks_discarded' : 'admin.webhooks_replayed', 'webhook_events',
                ['count' => $events->count(), 'ids' => $events->pluck('id')->take(50)->all()], actor: ActorType::PlatformAdmin);
        }

        return $events->count();
    }
}
