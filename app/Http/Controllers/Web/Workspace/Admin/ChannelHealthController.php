<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Workspace\Admin;

use App\Actions\Workspace\Admin\Channels\BulkChannelAction;
use App\Actions\Workspace\Admin\Channels\NotifyChannelTenant;
use App\Actions\Workspace\Admin\Channels\RecheckChannel;
use App\Actions\Workspace\Admin\Channels\ResubscribeChannelWebhooks;
use App\Enums\ChannelStatus;
use App\Http\Requests\Workspace\Admin\ChannelActionRequest;
use App\Http\Requests\Workspace\Admin\ChannelBulkActionRequest;
use App\Http\Resources\Workspace\Admin\ChannelHealthResource;
use App\Models\AuditLog;
use App\Models\Channel;
use App\Services\Workspace\AdminStats;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Response;

/**
 * Channel health across all tenants (Figma 36:44076): token, webhook subscription, last event, 24 h error rate,
 * plus the support actions (spec §6.3 #10): re-check now, force resubscribe, notify tenant, and bulk versions.
 */
class ChannelHealthController extends AdminController
{
    public const array ISSUES = ['needs_reauth', 'webhook_missing', 'errors', 'quality'];

    public function index(Request $request): Response
    {
        $filters = $request->only(['q', 'type', 'health', 'issue', 'plan']);

        return AdminStats::platform(function () use ($filters): Response {
            $channels = Channel::query()
                ->whereNull('disconnected_at')
                ->with('workspace:id,name,plan')
                ->select('channels.*')
                ->addSelect(['last_notified_at' => AuditLog::query()->select('created_at')
                    ->where('action', NotifyChannelTenant::AUDIT_ACTION)
                    ->whereRaw('audit_logs.target_id = channels.id::text')
                    ->latest('created_at')->limit(1)])
                ->withCount([
                    'messages as sent_24h' => fn ($q) => $q->where('direction', 'outbound')->where('delivery_status', '!=', 'failed')->where('created_at', '>=', now()->subDay()),
                    'messages as failed_24h' => fn ($q) => $q->where('delivery_status', 'failed')->where('created_at', '>=', now()->subDay()),
                ])
                ->when(filled($filters['type'] ?? null), fn (Builder $q) => $q->where('type', $filters['type']))
                ->when(filled($filters['plan'] ?? null), fn (Builder $q) => $q->whereHas('workspace', fn (Builder $ws) => $ws->where('plan', $filters['plan'])))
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
            $issue = in_array($filters['issue'] ?? null, self::ISSUES, true) ? $filters['issue'] : null;
            if ($issue !== null) {
                $items = $items->filter(fn (array $c): bool => match ($issue) {
                    'needs_reauth' => $c['status'] === ChannelStatus::NeedsReauth->value || $c['token_status'] === 'expired',
                    'webhook_missing' => ! $c['webhook_subscribed'],
                    'errors' => ($c['error_rate_24h'] ?? 0) >= 1 || $c['status'] === ChannelStatus::Error->value,
                    'quality' => in_array($c['quality_rating'], ['RED', 'YELLOW'], true),
                })->values();
            }

            $summary = $items->groupBy(fn (array $c): string => $c['type'] === 'fb_comments' ? 'messenger' : (string) $c['type'])->map(fn ($group) => [
                'total' => $group->count(),
                'healthy' => $group->where('health', 'healthy')->count(),
                'at_risk' => $group->where('health', 'at_risk')->count(),
                'broken' => $group->where('health', 'broken')->count(),
            ]);
            $health = $filters['health'] ?? 'broken';
            $reauth = $items->filter(fn (array $c) => $c['status'] === ChannelStatus::NeedsReauth->value);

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
                // Every broken connection (for "Resubscribe all broken" / "Notify affected tenants"), and the reconnect insight.
                'broken_ids' => $items->where('health', 'broken')->pluck('id')->values()->take(BulkChannelAction::MAX),
                'reauth' => [
                    'count' => $reauth->count(),
                    'today' => $reauth->filter(fn (array $c) => $c['last_error_at'] !== null && now()->parse($c['last_error_at'])->isToday())->count(),
                    'ids' => $reauth->pluck('id')->values()->take(BulkChannelAction::MAX),
                    'notifiable' => $reauth->filter(fn (array $c) => ($c['last_notified_at'] ?? null) === null
                        || now()->parse($c['last_notified_at'])->lt(now()->subHours(NotifyChannelTenant::COOLDOWN_HOURS)))->count(),
                ],
            ]);
        });
    }

    /** Re-check now: run the live health check for one channel and reload. */
    public function recheck(Channel $channel, RecheckChannel $action): RedirectResponse
    {
        $health = $action->handle($channel);
        $issue = $health['issue'] ?? null;

        return back()->with('toast', [
            'type' => $issue === null ? 'success' : 'warning',
            'message' => $issue === null
                ? __('admin_channels.toast.rechecked_ok', ['name' => $channel->name])
                : __('admin_channels.toast.rechecked_issue', ['name' => $channel->name, 'issue' => __('admin_channels.issues.'.$issue)]),
        ]);
    }

    /** Force webhook resubscribe (audited). A token error marks the channel needs_reauth. */
    public function resubscribe(ChannelActionRequest $request, Channel $channel, ResubscribeChannelWebhooks $action): RedirectResponse
    {
        $r = $action->handle($channel, (string) $request->validated('reason'));

        return back()->with('toast', match ($r['result']) {
            ResubscribeChannelWebhooks::SUBSCRIBED => __('admin_channels.toast.resubscribed', ['name' => $channel->name]),
            ResubscribeChannelWebhooks::NEEDS_REAUTH => ['type' => 'error', 'message' => __('admin_channels.toast.resubscribe_reauth', ['name' => $channel->name])],
            default => ['type' => 'error', 'message' => __('admin_channels.toast.resubscribe_failed', ['name' => $channel->name])],
        });
    }

    /** Notify the tenant's owner and admins (in-app + email), once per channel per 24 h (audited). */
    public function notify(ChannelActionRequest $request, Channel $channel, NotifyChannelTenant $action): RedirectResponse
    {
        $sent = $action->handle($channel, (string) $request->validated('reason'));

        return back()->with('toast', __('admin_channels.toast.notified', ['count' => $sent, 'name' => $channel->workspace->name ?? $channel->name]));
    }

    /** Bulk re-check / resubscribe / notify on the selected channels. */
    public function bulk(ChannelBulkActionRequest $request, BulkChannelAction $action): RedirectResponse
    {
        /** @var list<string> $ids */
        $ids = array_values((array) $request->validated('ids'));
        $verb = (string) $request->validated('action');
        $stats = $action->handle($verb, $ids, $request->validated('reason'));

        return back()->with('toast', [
            'type' => $stats['failed'] + $stats['needs_reauth'] > 0 ? 'warning' : 'success',
            'message' => __('admin_channels.toast.bulk_'.$verb, $stats),
        ]);
    }
}
