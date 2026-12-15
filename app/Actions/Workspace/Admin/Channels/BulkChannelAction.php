<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Admin\Channels;

use App\Exceptions\DomainException;
use App\Models\Channel;
use Throwable;

/**
 * Admin console · bulk actions on selected channels: re-check, force resubscribe or notify tenant.
 * Each channel is handled (and audited) on its own; one failure never stops the rest. Tenants already notified
 * in the last 24 h are skipped, and a tenant with several selected channels is still told about each channel once.
 */
final class BulkChannelAction
{
    public const array ACTIONS = ['recheck', 'resubscribe', 'notify'];

    public const int MAX = 100;

    public function __construct(
        private readonly RecheckChannel $recheck,
        private readonly ResubscribeChannelWebhooks $resubscribe,
        private readonly NotifyChannelTenant $notify,
    ) {}

    /**
     * @param  list<string>  $ids
     * @return array{done: int, skipped: int, failed: int, needs_reauth: int}
     */
    public function handle(string $action, array $ids, ?string $reason): array
    {
        if (! in_array($action, self::ACTIONS, true)) {
            throw DomainException::make('INVALID_ACTION', 'Unknown bulk action', 422);
        }
        $stats = ['done' => 0, 'skipped' => 0, 'failed' => 0, 'needs_reauth' => 0];
        $reason = $reason ?? '';

        $channels = Channel::query()->whereIn('id', array_slice(array_values(array_unique($ids)), 0, self::MAX))
            ->whereNull('disconnected_at')->get();

        foreach ($channels as $channel) {
            try {
                if ($action === 'resubscribe') {
                    $this->tally($stats, $this->resubscribe->handle($channel, $reason)['result']);

                    continue;
                }
                $action === 'notify' ? $this->notify->handle($channel, $reason) : $this->recheck->handle($channel);
                $stats['done']++;
            } catch (DomainException) {
                $stats['skipped']++; // notified in the last 24 h
            } catch (Throwable) {
                $stats['failed']++;
            }
        }

        $stats['skipped'] += max(0, count(array_unique($ids)) - $channels->count());

        return $stats;
    }

    /**
     * @param  array{done: int, skipped: int, failed: int, needs_reauth: int}  $stats
     */
    private function tally(array &$stats, string $result): void
    {
        match ($result) {
            ResubscribeChannelWebhooks::SUBSCRIBED => $stats['done']++,
            ResubscribeChannelWebhooks::NEEDS_REAUTH => $stats['needs_reauth']++,
            default => $stats['failed']++,
        };
    }
}
