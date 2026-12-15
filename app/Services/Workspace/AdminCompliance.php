<?php

declare(strict_types=1);

namespace App\Services\Workspace;

use App\Enums\DataDeletionSource;
use App\Enums\DataDeletionStatus;
use App\Models\DataDeletionRequest;
use App\Models\Workspace;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Query\Builder as QueryBuilder;
use Illuminate\Support\Facades\DB;

/**
 * Admin console · Compliance (spec §6.3 #21): queries and KPIs for the Meta data-deletion / deauthorize log
 * and soft-deleted workspaces. Call inside AdminStats::platform().
 */
final class AdminCompliance
{
    /** Meta expects a deletion to be completed; we flag anything still open after 30 days. */
    public const int SLA_DAYS = 30;

    /** Soft-deleted workspaces stay recoverable for 30 days before the retention purge. */
    public const int RECOVERY_DAYS = 30;

    public const array TABS = ['open', 'failed', 'completed', 'all', 'workspaces'];

    public const array RANGES = ['7', '30', '90', 'all'];

    private const array OPEN = [DataDeletionStatus::Received->value, DataDeletionStatus::Processing->value, DataDeletionStatus::Failed->value];

    public static function ref(DataDeletionRequest $request): string
    {
        return 'DDR-'.strtoupper(substr((string) $request->confirmation_code, 0, 6));
    }

    /**
     * @param  array{status?: string|null, type?: string|null, range?: string|null, q?: string|null}  $filters
     * @return Builder<DataDeletionRequest>
     */
    public static function requestsQuery(array $filters): Builder
    {
        $query = DataDeletionRequest::query()->with(['workspace:id,name', 'channel:id,type,name,workspace_id', 'resolver:id,name']);

        match ($filters['status'] ?? 'open') {
            'open' => self::scopeOpen($query),
            'failed' => self::scopeOpen($query)->where('status', DataDeletionStatus::Failed->value),
            'completed' => $query->where('status', DataDeletionStatus::Completed->value),
            default => null,
        };

        if (in_array($filters['type'] ?? null, DataDeletionSource::values(), true)) {
            $query->where('source', $filters['type']);
        }

        if (in_array($filters['range'] ?? null, ['7', '30', '90'], true)) {
            $query->where('created_at', '>=', now()->subDays((int) $filters['range']));
        }

        if (filled($filters['q'] ?? null)) {
            $term = '%'.str_replace(['%', '_'], ['\%', '\_'], trim((string) $filters['q'])).'%';
            $query->where(fn (Builder $w) => $w->where('provider_user_id', 'ilike', $term)
                ->orWhere('confirmation_code', 'ilike', $term)
                ->orWhereHas('workspace', fn (Builder $ws) => $ws->where('name', 'ilike', $term)));
        }

        return $query->latest('created_at');
    }

    /**
     * @param  Builder<DataDeletionRequest>  $query
     * @return Builder<DataDeletionRequest>
     */
    private static function scopeOpen(Builder $query): Builder
    {
        return $query->whereNull('resolved_at')->whereIn('status', self::OPEN);
    }

    private static function open(): QueryBuilder
    {
        return DB::table('data_deletion_requests')->whereNull('resolved_at')->whereIn('status', self::OPEN);
    }

    /**
     * Tab counts.
     *
     * @return array<string, int>
     */
    public static function counts(): array
    {
        return [
            'open' => self::open()->count(),
            'failed' => self::open()->where('status', DataDeletionStatus::Failed->value)->count(),
            'completed' => DB::table('data_deletion_requests')->where('status', DataDeletionStatus::Completed->value)->count(),
            'all' => DB::table('data_deletion_requests')->count(),
            'workspaces' => DB::table('workspaces')->whereNotNull('deleted_at')->count(),
        ];
    }

    /** Sidebar badge: open requests that need a person (failed or overdue). */
    public static function attentionCount(): int
    {
        return self::open()->where(fn (QueryBuilder $q) => $q->where('status', DataDeletionStatus::Failed->value)
            ->orWhere('created_at', '<', now()->subDays(self::SLA_DAYS)))->count();
    }

    /**
     * Stat cards (Figma 37:50248): open requests, median completion, Meta callbacks (30 d), overdue.
     *
     * @return array<string, mixed>
     */
    public static function kpis(): array
    {
        $now = now();
        $median = DB::table('data_deletion_requests')
            ->where('status', DataDeletionStatus::Completed->value)
            ->whereNotNull('completed_at')
            ->where('created_at', '>=', $now->copy()->subDays(90))
            ->selectRaw('percentile_cont(0.5) within group (order by extract(epoch from (completed_at - created_at))) as p50')
            ->value('p50');

        $callbacks = DB::table('data_deletion_requests')->where('source', DataDeletionSource::MetaCallback->value)
            ->where('created_at', '>=', $now->copy()->subDays(30));

        return [
            'open' => self::open()->count(),
            'due_this_week' => self::open()->whereBetween('created_at', [$now->copy()->subDays(self::SLA_DAYS), $now->copy()->subDays(self::SLA_DAYS - 7)])->count(),
            'failed' => self::open()->where('status', DataDeletionStatus::Failed->value)->count(),
            'median_completion_sec' => $median === null ? null : (float) $median,
            'callbacks_30d' => (clone $callbacks)->count(),
            'callbacks_failed_30d' => (clone $callbacks)->where('status', DataDeletionStatus::Failed->value)->whereNull('resolved_at')->count(),
            'overdue' => self::open()->where('created_at', '<', $now->copy()->subDays(self::SLA_DAYS))->count(),
            'sla_days' => self::SLA_DAYS,
            'series' => self::series(14),
        ];
    }

    /**
     * Per Dhaka day: requests received, completed, Meta callbacks and failures (zero-filled, oldest first).
     *
     * @return array{received: list<int>, completed: list<int>, callbacks: list<int>, failed: list<int>}
     */
    public static function series(int $days): array
    {
        $from = AdminStats::startOfToday()->subDays($days - 1);
        $created = DB::table('data_deletion_requests')->where('created_at', '>=', $from)
            ->selectRaw("(created_at AT TIME ZONE '".AdminStats::TZ."')::date as day, count(*) as n, count(*) filter (where source = 'meta_callback') as cb, count(*) filter (where status = 'failed') as f")
            ->groupByRaw('1')->get()->keyBy('day');
        $completed = DB::table('data_deletion_requests')->where('completed_at', '>=', $from)
            ->selectRaw("(completed_at AT TIME ZONE '".AdminStats::TZ."')::date as day, count(*) as n")->groupByRaw('1')->get()->keyBy('day');

        $out = ['received' => [], 'completed' => [], 'callbacks' => [], 'failed' => []];
        for ($i = 0; $i < $days; $i++) {
            $d = $from->copy()->addDays($i)->toDateString();
            $out['received'][] = (int) ($created[$d]->n ?? 0);
            $out['callbacks'][] = (int) ($created[$d]->cb ?? 0);
            $out['failed'][] = (int) ($created[$d]->f ?? 0);
            $out['completed'][] = (int) ($completed[$d]->n ?? 0);
        }

        return $out;
    }

    /**
     * Soft-deleted workspaces (owner deletions) with their recovery window, newest first.
     *
     * @return Builder<Workspace>
     */
    public static function workspaceDeletionsQuery(?string $q): Builder
    {
        return Workspace::onlyTrashed()
            ->with('owner:id,name,email')
            ->when(filled($q), function (Builder $query) use ($q): void {
                $term = '%'.str_replace(['%', '_'], ['\%', '\_'], trim((string) $q)).'%';
                $query->where(fn (Builder $w) => $w->where('name', 'ilike', $term)->orWhere('slug', 'ilike', $term)
                    ->orWhereHas('owner', fn (Builder $o) => $o->where('email', 'ilike', $term)));
            })
            ->orderByDesc('deleted_at');
    }
}
