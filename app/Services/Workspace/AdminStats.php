<?php

declare(strict_types=1);

namespace App\Services\Workspace;

use App\Enums\ChannelStatus;
use App\Enums\WebhookStatus;
use App\Enums\WorkspaceStatus;
use App\Models\Workspace;
use App\Support\Platform\PlatformSetting;
use App\Support\Tenancy\CurrentWorkspace;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Query\Builder as QueryBuilder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Read-only cross-tenant aggregates for the admin console. Every query runs inside
 * CurrentWorkspace::bypass() (platform code) and uses query-builder aggregates, never message content.
 */
final class AdminStats
{
    /** Configured FX rate used to show USD AI costs in BDT (Figma: "converted at ৳122.0/$"). */
    public const float BDT_PER_USD = 122.0;

    public const string TZ = 'Asia/Dhaka';

    private const array BROKEN = ['needs_reauth', 'error'];

    /**
     * @template T
     *
     * @param  \Closure(): T  $callback
     * @return T
     */
    public static function platform(\Closure $callback): mixed
    {
        return CurrentWorkspace::bypass($callback);
    }

    /**
     * Overview page (Figma 33:14414).
     *
     * @return array<string, mixed>
     */
    public static function overview(): array
    {
        return self::platform(function (): array {
            $now = now();
            $workspaces = DB::table('workspaces')->whereNull('deleted_at');

            $messages24 = DB::table('messages')->where('created_at', '>=', $now->subDay())->count();
            $messagesPrev7 = DB::table('messages')->whereBetween('created_at', [$now->subDays(8), $now->subDay()])->count();
            $avg7 = $messagesPrev7 / 7;

            $costToday = (int) DB::table('ai_usage_events')->where('created_at', '>=', self::startOfToday())->sum('cost_usd_micros');
            $costYesterday = (int) DB::table('ai_usage_events')
                ->whereBetween('created_at', [self::startOfToday()->subDay(), self::startOfToday()])->sum('cost_usd_micros');

            $channels = DB::table('channels')->whereNull('disconnected_at');
            $broken = (clone $channels)->whereIn('status', self::BROKEN)->count();
            $brokenYesterday = DB::table('channels')->whereNull('disconnected_at')->whereIn('status', self::BROKEN)
                ->where('last_error_at', '<', $now->subDay())->count();

            return [
                'kpis' => [
                    'tenants_total' => (clone $workspaces)->count(),
                    'tenants_active' => (clone $workspaces)->where('status', WorkspaceStatus::Active->value)->count(),
                    'tenants_new_month' => (clone $workspaces)->where('created_at', '>=', $now->startOfMonth())->count(),
                    'signups_today' => (clone $workspaces)->where('created_at', '>=', self::startOfToday())->count(),
                    'signups_7d' => (clone $workspaces)->where('created_at', '>=', $now->subDays(7))->count(),
                    'signups_30d' => (clone $workspaces)->where('created_at', '>=', $now->subDays(30))->count(),
                    'messages_24h' => $messages24,
                    'messages_change_pct' => $avg7 > 0 ? round(($messages24 - $avg7) / $avg7 * 100, 1) : null,
                    'ai_cost_today_usd_micros' => $costToday,
                    'ai_cost_yesterday_usd_micros' => $costYesterday,
                    'active_channels' => (clone $channels)->where('status', ChannelStatus::Active->value)->count(),
                    'broken_channels' => $broken,
                    'broken_channels_change' => $broken - $brokenYesterday,
                    'webhook_failed_24h' => DB::table('webhook_events')->where('status', WebhookStatus::Failed->value)->where('received_at', '>=', $now->subDay())->count(),
                    'delivery_failed_24h' => DB::table('messages')->where('delivery_status', 'failed')->where('created_at', '>=', $now->subDay())->count(),
                ],
                'series' => self::dailySeries(30),
                'top_spend_today' => self::topSpend(self::startOfToday(), 5),
                'system' => self::system(),
            ];
        });
    }

    /**
     * Messages and AI cost per Dhaka day for the last `$days` days (zero-filled).
     *
     * @return list<array{day: string, messages: int, ai_replies: int, ai_cost_usd_micros: int}>
     */
    public static function dailySeries(int $days, ?string $workspaceId = null): array
    {
        $from = self::startOfToday()->subDays($days - 1);
        $dayExpr = "(created_at AT TIME ZONE '".self::TZ."')::date";

        $messages = DB::table('messages')->selectRaw("$dayExpr as day, count(*) as n, count(*) filter (where sender_type = 'ai') as ai")
            ->where('created_at', '>=', $from)
            ->when($workspaceId, fn (QueryBuilder $q) => $q->where('workspace_id', $workspaceId))
            ->groupByRaw('1')->get()->keyBy('day');

        $cost = DB::table('ai_usage_events')->selectRaw("$dayExpr as day, sum(cost_usd_micros) as c")
            ->where('created_at', '>=', $from)
            ->when($workspaceId, fn (QueryBuilder $q) => $q->where('workspace_id', $workspaceId))
            ->groupByRaw('1')->get()->keyBy('day');

        $out = [];
        for ($i = 0; $i < $days; $i++) {
            $day = $from->addDays($i)->toDateString();
            $out[] = [
                'day' => $day,
                'messages' => (int) ($messages[$day]->n ?? 0),
                'ai_replies' => (int) ($messages[$day]->ai ?? 0),
                'ai_cost_usd_micros' => (int) ($cost[$day]->c ?? 0),
            ];
        }

        return $out;
    }

    /**
     * Top AI spenders since `$since`.
     *
     * @return list<array{workspace_id: string, name: string, plan: string, cost_usd_micros: int, replies: int, tokens: int}>
     */
    public static function topSpend(\DateTimeInterface $since, int $limit = 10): array
    {
        return array_values(DB::table('ai_usage_events as e')
            ->join('workspaces as w', 'w.id', '=', 'e.workspace_id')
            ->where('e.created_at', '>=', $since)
            ->groupBy('w.id', 'w.name', 'w.plan')
            ->orderByDesc('cost')
            ->limit($limit)
            ->get([
                'w.id', 'w.name', 'w.plan',
                DB::raw('sum(e.cost_usd_micros) as cost'),
                DB::raw('count(*) filter (where e.is_reply) as replies'),
                DB::raw('sum(e.input_tokens + e.output_tokens) as tokens'),
            ])
            ->map(fn ($r): array => [
                'workspace_id' => (string) $r->id,
                'name' => (string) $r->name,
                'plan' => (string) $r->plan,
                'cost_usd_micros' => (int) $r->cost,
                'replies' => (int) $r->replies,
                'tokens' => (int) $r->tokens,
            ])->all());
    }

    /**
     * Lightweight system status (Figma "System status" card).
     *
     * @return list<array{key: string, label: string, value: string, health: string}>
     */
    public static function system(): array
    {
        $backlog = DB::table('webhook_events')->where('status', WebhookStatus::Received->value)->where('received_at', '<', now()->subMinute())->count();
        $lastWebhook = DB::table('webhook_events')->max('received_at');
        $failedJobs = DB::getSchemaBuilder()->hasTable('failed_jobs') ? DB::table('failed_jobs')->where('failed_at', '>=', now()->subDay())->count() : 0;
        $aiErrors = DB::table('ai_usage_events')->where('created_at', '>=', now()->subHour())->selectRaw('count(*) as n, count(*) filter (where not success) as f')->first();
        $aiRate = ($aiErrors->n ?? 0) > 0 ? $aiErrors->f / $aiErrors->n : 0;

        return [
            ['key' => 'database', 'label' => 'Database', 'value' => 'ok', 'health' => 'healthy'],
            ['key' => 'webhooks', 'label' => 'Webhook ingest', 'value' => 'backlog '.$backlog, 'health' => $backlog > 100 ? 'broken' : ($backlog > 0 ? 'at_risk' : 'healthy')],
            ['key' => 'last_webhook', 'label' => 'Last webhook', 'value' => $lastWebhook ? Carbon::parse($lastWebhook)->diffForHumans(short: true) : '—', 'health' => $lastWebhook ? 'healthy' : 'unknown'],
            ['key' => 'jobs', 'label' => 'Workers & queues', 'value' => 'failed 24h '.$failedJobs, 'health' => $failedJobs > 20 ? 'broken' : ($failedJobs > 0 ? 'at_risk' : 'healthy')],
            ['key' => 'llm', 'label' => 'LLM providers', 'value' => 'err '.round($aiRate * 100, 1).'%', 'health' => $aiRate > 0.2 ? 'broken' : ($aiRate > 0.02 ? 'degraded' : 'healthy')],
        ];
    }

    /**
     * Tenants query with list aggregates (TenantResource reads them).
     *
     * @param  array{q?: string|null, status?: string|null, health?: string|null, plan?: string|null, channel?: string|null}  $filters
     * @return Builder<Workspace>
     */
    public static function tenantsQuery(array $filters): Builder
    {
        $since = now()->subDays(30);
        $broken = "'".implode("','", self::BROKEN)."'";

        $query = Workspace::query()
            ->with('owner:id,name,email')
            ->withCount(['memberships as members_count'])
            ->select('workspaces.*')
            ->selectSub(fn (QueryBuilder $q) => $q->from('channels')->selectRaw("string_agg(distinct type, ',')")->whereColumn('channels.workspace_id', 'workspaces.id')->whereNull('disconnected_at'), 'channel_types')
            ->selectSub(fn (QueryBuilder $q) => $q->from('channels')->selectRaw('count(*)')->whereColumn('channels.workspace_id', 'workspaces.id')->whereNull('disconnected_at'), 'channels_count')
            ->selectSub(fn (QueryBuilder $q) => $q->from('channels')->selectRaw('count(*)')->whereColumn('channels.workspace_id', 'workspaces.id')->whereNull('disconnected_at')->whereRaw("status in ($broken)"), 'broken_channels')
            ->selectSub(fn (QueryBuilder $q) => $q->from('channels')->selectRaw('count(*)')->whereColumn('channels.workspace_id', 'workspaces.id')->whereNull('disconnected_at')->where('status', 'active')->where('webhook_subscribed', false), 'at_risk_channels')
            ->selectSub(fn (QueryBuilder $q) => $q->from('usage_counters')->selectRaw('coalesce(sum(value), 0)')->whereColumn('usage_counters.workspace_id', 'workspaces.id')->where('metric', 'ai_replies')->where('day', '>=', $since->toDateString()), 'ai_replies_30d')
            ->selectSub(fn (QueryBuilder $q) => $q->from('ai_usage_events')->selectRaw('coalesce(sum(cost_usd_micros), 0)')->whereColumn('ai_usage_events.workspace_id', 'workspaces.id')->where('created_at', '>=', $since), 'ai_cost_30d')
            ->selectSub(fn (QueryBuilder $q) => $q->from('feature_flag_overrides')->selectRaw('count(*)')->whereColumn('feature_flag_overrides.workspace_id', 'workspaces.id'), 'overrides_count');

        if (filled($filters['q'] ?? null)) {
            $term = '%'.str_replace(['%', '_'], ['\%', '\_'], trim((string) $filters['q'])).'%';
            $query->where(fn (Builder $w) => $w
                ->where('workspaces.name', 'ilike', $term)
                ->orWhere('workspaces.slug', 'ilike', $term)
                ->orWhere('workspaces.phone', 'ilike', $term)
                ->orWhere('workspaces.id', 'ilike', $term)
                ->orWhereHas('owner', fn (Builder $o) => $o->where('email', 'ilike', $term)->orWhere('name', 'ilike', $term))
                ->orWhereExists(fn (QueryBuilder $c) => $c->from('channels')->whereColumn('channels.workspace_id', 'workspaces.id')
                    ->where(fn (QueryBuilder $x) => $x->where('external_id', 'ilike', $term)->orWhere('external_parent_id', 'ilike', $term)->orWhere('name', 'ilike', $term))));
        }

        if (in_array($filters['status'] ?? null, WorkspaceStatus::values(), true)) {
            $query->where('workspaces.status', $filters['status']);
        }

        if (filled($filters['plan'] ?? null)) {
            $query->where('workspaces.plan', $filters['plan']);
        }

        if (filled($filters['channel'] ?? null)) {
            $query->whereExists(fn (QueryBuilder $c) => $c->from('channels')->whereColumn('channels.workspace_id', 'workspaces.id')->whereNull('disconnected_at')->where('type', $filters['channel']));
        }

        $hasChannels = fn (QueryBuilder $c) => $c->from('channels')->whereColumn('channels.workspace_id', 'workspaces.id')->whereNull('disconnected_at');
        match ($filters['health'] ?? null) {
            'broken' => $query->whereExists(fn (QueryBuilder $c) => $hasChannels($c)->whereRaw("status in ($broken)")),
            'at_risk' => $query->whereNotExists(fn (QueryBuilder $c) => $hasChannels($c)->whereRaw("status in ($broken)"))
                ->whereExists(fn (QueryBuilder $c) => $hasChannels($c)->where('webhook_subscribed', false)),
            'healthy' => $query->whereExists($hasChannels)
                ->whereNotExists(fn (QueryBuilder $c) => $hasChannels($c)->where(fn (QueryBuilder $x) => $x->whereRaw("status in ($broken)")->orWhere('webhook_subscribed', false))),
            'unknown' => $query->whereNotExists($hasChannels),
            default => null,
        };

        return $query->orderByRaw('workspaces.last_active_at desc nulls last')->orderByDesc('workspaces.created_at');
    }

    /**
     * Tab counts + KPI tiles for the tenants list (Figma 33:74821).
     *
     * @return array<string, int>
     */
    public static function tenantCounts(): array
    {
        $base = DB::table('workspaces')->whereNull('deleted_at');
        $broken = "'".implode("','", self::BROKEN)."'";

        return [
            'all' => (clone $base)->count(),
            'active' => (clone $base)->where('status', 'active')->count(),
            'suspended' => (clone $base)->where('status', 'suspended')->count(),
            'new_month' => (clone $base)->where('created_at', '>=', now()->startOfMonth())->count(),
            'new_7d' => (clone $base)->where('created_at', '>=', now()->subDays(7))->count(),
            'no_channels' => (clone $base)->whereNotExists(fn (QueryBuilder $c) => $c->from('channels')->whereColumn('channels.workspace_id', 'workspaces.id')->whereNull('disconnected_at'))->count(),
            'broken' => (clone $base)->whereExists(fn (QueryBuilder $c) => $c->from('channels')->whereColumn('channels.workspace_id', 'workspaces.id')->whereNull('disconnected_at')->whereRaw("status in ($broken)"))->count(),
        ];
    }

    /**
     * AI cost per tenant per provider (Figma 36:28949 "Usage & AI token costs").
     *
     * @return array<string, mixed>
     */
    public static function aiCost(int $days): array
    {
        return self::platform(function () use ($days): array {
            $since = self::startOfToday()->subDays($days - 1);
            $prevSince = $since->subDays($days);
            $events = DB::table('ai_usage_events')->where('created_at', '>=', $since);

            $totals = (clone $events)->selectRaw('coalesce(sum(cost_usd_micros), 0) as cost, count(*) filter (where is_reply) as replies, coalesce(sum(input_tokens + output_tokens), 0) as tokens, count(*) as calls, count(*) filter (where not success) as failures')->first();
            $prev = DB::table('ai_usage_events')->whereBetween('created_at', [$prevSince, $since])
                ->selectRaw('coalesce(sum(cost_usd_micros), 0) as cost, count(*) filter (where is_reply) as replies')->first();

            $byProvider = (clone $events)->groupBy('provider')->orderByDesc('cost')
                ->get(['provider', DB::raw('sum(cost_usd_micros) as cost'), DB::raw('count(*) as calls'), DB::raw('sum(input_tokens + output_tokens) as tokens')])
                ->map(fn ($r): array => ['provider' => $r->provider, 'cost_usd_micros' => (int) $r->cost, 'calls' => (int) $r->calls, 'tokens' => (int) $r->tokens])->all();

            $byModel = (clone $events)->groupBy('provider', 'model')->orderByDesc('cost')->limit(8)
                ->get(['provider', 'model', DB::raw('sum(cost_usd_micros) as cost'), DB::raw('sum(input_tokens + output_tokens) as tokens')])
                ->map(fn ($r): array => ['provider' => $r->provider, 'model' => $r->model, 'cost_usd_micros' => (int) $r->cost, 'tokens' => (int) $r->tokens])->all();

            $tenants = collect(self::topSpend($since, 25));
            $matrix = DB::table('ai_usage_events')->where('created_at', '>=', $since)->whereIn('workspace_id', $tenants->pluck('workspace_id'))
                ->groupBy('workspace_id', 'provider')->get(['workspace_id', 'provider', DB::raw('sum(cost_usd_micros) as cost')])
                ->groupBy('workspace_id');

            $series = self::dailySeries($days);
            $costs = array_column($series, 'ai_cost_usd_micros');
            $baseline = count($costs) > 1 ? array_sum(array_slice($costs, 0, -1)) / (count($costs) - 1) : 0;
            $todayCost = (int) end($costs);

            // Anomaly: a tenant whose spend today is > 3× its trailing 7-day daily average.
            $anomaly = DB::table('ai_usage_events as e')->join('workspaces as w', 'w.id', '=', 'e.workspace_id')
                ->where('e.created_at', '>=', self::startOfToday()->subDays(7))
                ->groupBy('w.id', 'w.name')
                ->havingRaw('sum(e.cost_usd_micros) filter (where e.created_at >= ?) > 3 * greatest(sum(e.cost_usd_micros) filter (where e.created_at < ?) / 7.0, 1)', [self::startOfToday(), self::startOfToday()])
                ->havingRaw('sum(e.cost_usd_micros) filter (where e.created_at >= ?) > 100000', [self::startOfToday()])
                ->orderByRaw('sum(e.cost_usd_micros) filter (where e.created_at >= ?) desc', [self::startOfToday()])
                ->selectRaw('w.id, w.name, sum(e.cost_usd_micros) filter (where e.created_at >= ?) as today, sum(e.cost_usd_micros) filter (where e.created_at < ?) / 7.0 as baseline', [self::startOfToday(), self::startOfToday()])
                ->first();

            return [
                'days' => $days,
                'fx_bdt_per_usd' => (float) PlatformSetting::get('fx.bdt_per_usd', self::BDT_PER_USD),
                'totals' => [
                    'cost_usd_micros' => (int) $totals->cost,
                    'replies' => (int) $totals->replies,
                    'tokens' => (int) $totals->tokens,
                    'calls' => (int) $totals->calls,
                    'failures' => (int) $totals->failures,
                    'prev_cost_usd_micros' => (int) $prev->cost,
                    'prev_replies' => (int) $prev->replies,
                ],
                'series' => $series,
                'baseline_usd_micros' => (int) round($baseline),
                'today_usd_micros' => $todayCost,
                'by_provider' => $byProvider,
                'by_model' => $byModel,
                'tenants' => $tenants->map(fn (array $t): array => [
                    ...$t,
                    'providers' => collect($matrix->get($t['workspace_id'], []))->mapWithKeys(fn ($r) => [$r->provider => (int) $r->cost])->all(),
                ])->values()->all(),
                'anomaly' => $anomaly === null ? null : [
                    'workspace_id' => $anomaly->id,
                    'name' => $anomaly->name,
                    'today_usd_micros' => (int) $anomaly->today,
                    'baseline_usd_micros' => (int) round((float) $anomaly->baseline),
                ],
            ];
        });
    }

    public static function startOfToday(): CarbonInterface
    {
        return now(self::TZ)->startOfDay()->utc();
    }
}
