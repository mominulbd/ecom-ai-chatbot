<?php

declare(strict_types=1);

namespace App\Jobs\Couriers;

use App\Actions\Couriers\SyncConsignmentStatus;
use App\Enums\Couriers\ConsignmentStatus;
use App\Jobs\Concerns\InteractsWithWorkspace;
use App\Models\CourierConsignment;
use App\Models\Workspace;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

/**
 * Scheduled status poll for one workspace's active consignments (safety net for missed webhooks).
 * Only parcels not synced in the last 2 hours, booked in the last 30 days, 100 per run.
 */
final class PollConsignmentStatuses implements ShouldBeUnique, ShouldQueue
{
    use InteractsWithWorkspace, Queueable;

    public int $tries = 1;

    public int $timeout = 600;

    public function __construct(string $workspaceId)
    {
        $this->workspaceId = $workspaceId;
    }

    public function uniqueId(): string
    {
        return $this->workspaceId;
    }

    public function handle(SyncConsignmentStatus $sync): void
    {
        CourierConsignment::query()
            ->whereIn('status', array_map(fn (ConsignmentStatus $s) => $s->value, array_filter(ConsignmentStatus::cases(), fn ($s) => $s->isActive())))
            ->whereNotNull('consignment_id')
            ->where('booked_at', '>=', now()->subDays(30))
            ->where(fn ($q) => $q->whereNull('last_synced_at')->orWhere('last_synced_at', '<', now()->subHours(2)))
            ->orderBy('last_synced_at')
            ->limit(100)
            ->get()
            ->each(fn (CourierConsignment $c) => $sync->handle($c));
    }

    /** Fan out one job per workspace with active parcels. */
    public static function dispatchForAll(): void
    {
        $ids = CurrentWorkspace::bypass(fn () => CourierConsignment::query()
            ->whereIn('status', ['booked', 'picked_up', 'in_transit', 'out_for_delivery', 'hold', 'pending'])
            ->whereNotNull('consignment_id')->distinct()->pluck('workspace_id'));
        Workspace::query()->whereIn('id', $ids)->pluck('id')->each(fn (string $id) => self::dispatch($id));
    }
}
