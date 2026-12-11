<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Workspace\Admin;

use App\Http\Resources\Workspace\Admin\ChannelHealthResource;
use App\Models\Channel;
use App\Services\Workspace\AdminStats;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Inertia\Response;

/**
 * Channel health across all tenants (Figma 36:44076): token, webhook subscription, last event, 24 h error rate.
 */
class ChannelHealthController extends AdminController
{
    public function index(Request $request): Response
    {
        $filters = $request->only(['q', 'type', 'health']);

        return AdminStats::platform(function () use ($filters): Response {
            $channels = Channel::query()
                ->whereNull('disconnected_at')
                ->with('workspace:id,name,plan')
                ->withCount([
                    'messages as sent_24h' => fn ($q) => $q->where('direction', 'outbound')->where('delivery_status', '!=', 'failed')->where('created_at', '>=', now()->subDay()),
                    'messages as failed_24h' => fn ($q) => $q->where('delivery_status', 'failed')->where('created_at', '>=', now()->subDay()),
                ])
                ->when(filled($filters['type'] ?? null), fn (Builder $q) => $q->where('type', $filters['type']))
                ->when(filled($filters['q'] ?? null), function (Builder $q) use ($filters): void {
                    $term = '%'.trim((string) $filters['q']).'%';
                    $q->where(fn (Builder $w) => $w->where('name', 'ilike', $term)->orWhere('external_id', 'ilike', $term)
                        ->orWhere('external_parent_id', 'ilike', $term)->orWhere('username', 'ilike', $term)
                        ->orWhereHas('workspace', fn (Builder $ws) => $ws->where('name', 'ilike', $term)));
                })
                ->orderByRaw("case when status in ('needs_reauth', 'error') then 0 when webhook_subscribed = false then 1 else 2 end")
                ->orderByRaw('last_error_at desc nulls last')
                ->limit(500)
                ->get();

            $items = collect(ChannelHealthResource::collection($channels)->resolve());
            $summary = $items->groupBy('type')->map(fn ($group) => [
                'total' => $group->count(),
                'healthy' => $group->where('health', 'healthy')->count(),
                'at_risk' => $group->where('health', 'at_risk')->count(),
                'broken' => $group->where('health', 'broken')->count(),
            ]);
            $health = $filters['health'] ?? 'broken';

            return $this->render('admin/channels/index', [
                'filters' => (object) $filters,
                'summary' => $summary,
                'counts' => [
                    'broken' => $items->where('health', 'broken')->count(),
                    'at_risk' => $items->where('health', 'at_risk')->count(),
                    'healthy' => $items->where('health', 'healthy')->count(),
                    'all' => $items->count(),
                ],
                'health' => $health,
                'channels' => $items->when($health !== 'all', fn ($c) => $c->where('health', $health))->values()->take(100),
            ]);
        });
    }
}
