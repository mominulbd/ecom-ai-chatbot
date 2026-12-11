<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Workspace\Admin;

use App\Http\Resources\Workspace\Admin\AuditLogResource;
use App\Models\AuditLog;
use App\Services\Workspace\AdminStats;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Response;

/**
 * Audit log viewer (Figma 37:50884): append-only events across tenants with filters and an event detail.
 */
class AuditLogController extends AdminController
{
    public function index(Request $request): Response
    {
        $filters = $request->only(['q', 'actor', 'action', 'workspace', 'risk', 'days']);
        $days = in_array((int) ($filters['days'] ?? 7), [1, 7, 30, 90], true) ? (int) ($filters['days'] ?? 7) : 7;

        return AdminStats::platform(function () use ($filters, $days, $request): Response {
            $query = AuditLog::query()
                ->with(['actor:id,name,email,is_platform_admin', 'workspace:id,name'])
                ->where('created_at', '>=', now()->subDays($days))
                ->when(($filters['actor'] ?? null) !== null && in_array($filters['actor'], ['user', 'platform_admin', 'ai', 'system'], true),
                    fn (Builder $q) => $q->where('actor_type', $filters['actor']))
                ->when(filled($filters['action'] ?? null), fn (Builder $q) => $q->where('action', 'like', $filters['action'].'%'))
                ->when(filled($filters['workspace'] ?? null), fn (Builder $q) => $q->where('workspace_id', $filters['workspace']))
                ->when(($filters['risk'] ?? null) === 'high', fn (Builder $q) => $q->where(fn (Builder $w) => $w
                    ->where('action', 'like', 'admin.%')->orWhere('action', 'like', '%flag%')->orWhere('action', 'like', '%role_changed%')
                    ->orWhere('action', 'like', '%ownership%')->orWhere('action', 'like', 'impersonation.write%')))
                ->when(! filled($filters['action'] ?? null), fn (Builder $q) => $q->where('action', '!=', 'impersonation.page_view'))
                ->when(filled($filters['q'] ?? null), function (Builder $q) use ($filters): void {
                    $term = '%'.trim((string) $filters['q']).'%';
                    $q->where(fn (Builder $w) => $w->where('action', 'ilike', $term)->orWhere('ip', 'ilike', $term)->orWhere('target_id', 'ilike', $term)
                        ->orWhereHas('actor', fn (Builder $a) => $a->where('name', 'ilike', $term)->orWhere('email', 'ilike', $term))
                        ->orWhereHas('workspace', fn (Builder $ws) => $ws->where('name', 'ilike', $term)));
                })
                ->latest('created_at');

            $events = $query->paginate(25)->withQueryString();
            $selectedId = $request->query('event', $events->first()?->id);
            $selected = $selectedId ? AuditLog::query()->with(['actor:id,name,email,is_platform_admin', 'workspace:id,name'])->find($selectedId) : null;

            return $this->render('admin/audit/index', [
                'filters' => (object) [...$filters, 'days' => $days],
                'events' => AuditLogResource::collection($events),
                'selected' => $selected ? AuditLogResource::make($selected)->resolve() : null,
                'actions' => DB::table('audit_logs')->where('created_at', '>=', now()->subDays(90))
                    ->selectRaw("split_part(action, '.', 1) as prefix")->distinct()->orderBy('prefix')->pluck('prefix'),
            ]);
        });
    }
}
