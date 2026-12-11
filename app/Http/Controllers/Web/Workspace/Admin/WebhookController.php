<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Workspace\Admin;

use App\Actions\Workspace\Admin\ReplayWebhookEvents;
use App\Enums\WebhookStatus;
use App\Http\Requests\Workspace\Admin\WebhookBatchRequest;
use App\Http\Resources\Workspace\Admin\WebhookEventResource;
use App\Models\WebhookEvent;
use App\Services\Workspace\AdminStats;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Response;

/**
 * Webhook monitor (Figma 36:44950): ingest rate, processing lag, signature failures, duplicates and the
 * dead-letter queue (failed webhook_events) with replay / discard.
 */
class WebhookController extends AdminController
{
    public function index(Request $request): Response
    {
        $hours = match ($request->query('range')) {
            'week' => 24 * 7,
            'month' => 24 * 30,
            default => 24,
        };

        return AdminStats::platform(function () use ($hours, $request): Response {
            $since = now()->subHours($hours);
            $base = DB::table('webhook_events')->where('received_at', '>=', $since);

            $totals = (clone $base)->selectRaw("count(*) as total,
                count(*) filter (where not signature_ok) as bad_signature,
                count(*) filter (where status = 'failed') as failed,
                count(*) filter (where status = 'ignored') as ignored,
                percentile_cont(0.95) within group (order by extract(epoch from (processed_at - received_at))) filter (where processed_at is not null) as p95_lag")->first();

            $perProvider = (clone $base)->groupBy('provider')->get([
                'provider',
                DB::raw('count(*) as total'),
                DB::raw("count(*) filter (where status = 'failed') as failed"),
                DB::raw('percentile_cont(0.95) within group (order by extract(epoch from (processed_at - received_at))) filter (where processed_at is not null) as p95_lag'),
            ])->keyBy('provider');

            $hourly = (clone $base)->selectRaw("date_trunc('hour', received_at) as h, provider, count(*) as n")
                ->groupByRaw('1, 2')->orderBy('h')->get()->groupBy('provider')
                ->map(fn ($rows) => $rows->pluck('n')->map(fn ($n) => (int) $n)->values());

            $dlq = WebhookEvent::query()->with('workspace:id,name')->where('status', WebhookStatus::Failed)
                ->when(filled($request->query('provider')), fn ($q) => $q->where('provider', $request->query('provider')))
                ->latest('received_at')->paginate(25)->withQueryString();

            return $this->render('admin/webhooks/index', [
                'range' => $request->query('range', 'day'),
                'hours' => $hours,
                'totals' => [
                    'total' => (int) $totals->total,
                    'per_minute' => round($totals->total / ($hours * 60), 2),
                    'bad_signature' => (int) $totals->bad_signature,
                    'failed' => (int) $totals->failed,
                    'ignored' => (int) $totals->ignored,
                    'p95_lag_sec' => $totals->p95_lag === null ? null : round((float) $totals->p95_lag, 1),
                    'backlog' => DB::table('webhook_events')->where('status', WebhookStatus::Received->value)->where('received_at', '<', now()->subMinute())->count(),
                    'dlq' => DB::table('webhook_events')->where('status', WebhookStatus::Failed->value)->count(),
                ],
                'providers' => collect(['meta_page', 'meta_instagram', 'meta_whatsapp'])->map(fn (string $p): array => [
                    'provider' => $p,
                    'total' => (int) ($perProvider[$p]->total ?? 0),
                    'failed' => (int) ($perProvider[$p]->failed ?? 0),
                    'p95_lag_sec' => isset($perProvider[$p]) && $perProvider[$p]->p95_lag !== null ? round((float) $perProvider[$p]->p95_lag, 1) : null,
                    'trend' => $hourly[$p] ?? [],
                ])->values(),
                'dlq' => WebhookEventResource::collection($dlq),
            ]);
        });
    }

    public function batch(WebhookBatchRequest $request, ReplayWebhookEvents $action): RedirectResponse
    {
        $discard = $request->validated('action') === 'discard';
        $count = AdminStats::platform(fn () => $action->handle($request->validated('ids'), $discard));

        return back()->with('toast', __($discard ? 'admin.webhooks.discarded' : 'admin.webhooks.replayed', ['count' => $count]));
    }
}
