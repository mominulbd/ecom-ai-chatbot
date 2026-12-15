<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Workspace\Admin;

use App\Actions\Workspace\Admin\RerunDataDeletion;
use App\Actions\Workspace\Admin\ResolveDataDeletion;
use App\Enums\DataDeletionStatus;
use App\Http\Requests\Workspace\Admin\ResolveDataDeletionRequest;
use App\Http\Resources\Workspace\Admin\DataDeletionRequestResource;
use App\Models\DataDeletionRequest;
use App\Models\Workspace;
use App\Services\Workspace\AdminCompliance;
use App\Services\Workspace\AdminStats;
use Carbon\CarbonImmutable;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Compliance · data requests (Figma 37:50248, spec §6.3 #21 L1): the Meta data-deletion callback and
 * deauthorize log with a processing timeline, re-run / resolve actions, and soft-deleted workspaces.
 */
class ComplianceController extends AdminController
{
    public function index(Request $request): Response
    {
        $filters = $this->filters($request);

        return AdminStats::platform(function () use ($filters, $request): Response {
            $workspaces = $filters['status'] === 'workspaces';

            $requests = null;
            $selectedId = null;
            if (! $workspaces) {
                $requests = AdminCompliance::requestsQuery($filters)->paginate(25)->withQueryString();
                $selectedId = $request->query('request', $requests->first()?->id);
            }
            $selected = is_string($selectedId)
                ? DataDeletionRequest::query()->with(['workspace:id,name', 'channel:id,type,name,workspace_id', 'resolver:id,name'])->find($selectedId)
                : null;

            return $this->render('admin/compliance/index', [
                'filters' => (object) $filters,
                'kpis' => AdminCompliance::kpis(),
                'counts' => AdminCompliance::counts(),
                'requests' => $requests === null ? null : DataDeletionRequestResource::collection($requests),
                'selected' => $selected ? DataDeletionRequestResource::make($selected)->resolve() : null,
                'workspace_deletions' => $workspaces ? $this->workspaceDeletions($filters['q']) : null,
                'recovery_days' => AdminCompliance::RECOVERY_DAYS,
            ]);
        });
    }

    public function rerun(Request $request, DataDeletionRequest $dataRequest, RerunDataDeletion $action): RedirectResponse
    {
        $result = AdminStats::platform(fn () => $action->handle($dataRequest, $request->user()));

        return back()->with('toast', $result->status === DataDeletionStatus::Completed
            ? __('admin_compliance.rerun_done')
            : ['type' => 'error', 'message' => __('admin_compliance.rerun_failed', ['error' => (string) $result->error])]);
    }

    public function resolve(ResolveDataDeletionRequest $request, DataDeletionRequest $dataRequest, ResolveDataDeletion $action): RedirectResponse
    {
        AdminStats::platform(fn () => $action->handle($dataRequest, $request->user(), $request->validated('reason')));

        return back()->with('toast', __('admin_compliance.resolved'));
    }

    /** CSV register of the filtered data-deletion requests (ids, codes, dates and outcome; no personal data beyond the Meta user id). */
    public function export(Request $request): StreamedResponse
    {
        $filters = $this->filters($request);
        $filters['status'] = $filters['status'] === 'workspaces' ? 'all' : $filters['status'];

        return response()->streamDownload(function () use ($filters): void {
            $out = fopen('php://output', 'w');
            if ($out === false) {
                return;
            }
            fputcsv($out, ['ref', 'source', 'provider_user_id', 'tenant', 'channel', 'status', 'received_at', 'due_at', 'completed_at', 'channels_disconnected', 'identities_deleted', 'resolution_reason'], escape: '\\');
            AdminStats::platform(fn () => AdminCompliance::requestsQuery($filters)->cursor()->each(function (DataDeletionRequest $r) use ($out): void {
                fputcsv($out, [
                    AdminCompliance::ref($r),
                    $r->source->value,
                    $r->provider_user_id,
                    $r->workspace?->name,
                    $r->channel?->name,
                    $r->status->value,
                    $r->created_at->toIso8601String(),
                    $r->created_at->addDays(AdminCompliance::SLA_DAYS)->toIso8601String(),
                    $r->completed_at?->toIso8601String(),
                    (int) ($r->deleted['channels'] ?? 0),
                    (int) ($r->deleted['identities'] ?? 0),
                    $r->resolution_reason,
                ], escape: '\\');
            }));
            fclose($out);
        }, 'data-deletion-register-'.now()->format('Y-m-d').'.csv', ['Content-Type' => 'text/csv']);
    }

    /**
     * @return array{status: string, type: string|null, range: string, q: string|null}
     */
    private function filters(Request $request): array
    {
        $status = (string) $request->query('status', 'open');
        $range = (string) $request->query('range', 'all');
        $type = $request->query('type');

        return [
            'status' => in_array($status, AdminCompliance::TABS, true) ? $status : 'open',
            'type' => is_string($type) && $type !== '' ? $type : null,
            'range' => in_array($range, AdminCompliance::RANGES, true) ? $range : 'all',
            'q' => is_string($request->query('q')) && $request->query('q') !== '' ? (string) $request->query('q') : null,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function workspaceDeletions(?string $q): array
    {
        $page = AdminCompliance::workspaceDeletionsQuery($q)->paginate(25)->withQueryString();

        return [
            'data' => $page->getCollection()->map(function (Workspace $w): array {
                $deletedAt = CarbonImmutable::parse($w->deleted_at);
                $purgeAt = $deletedAt->addDays(AdminCompliance::RECOVERY_DAYS);

                return [
                    'id' => $w->id,
                    'name' => $w->name,
                    'slug' => $w->slug,
                    'plan' => (string) $w->plan,
                    'owner' => $w->owner === null ? null : ['name' => $w->owner->name, 'email' => $w->owner->email],
                    'deleted_at' => $deletedAt->toIso8601String(),
                    'purge_at' => $purgeAt->toIso8601String(),
                    'days_left' => max(0, (int) ceil(now()->diffInDays($purgeAt, false))),
                ];
            })->values()->all(),
            'meta' => [
                'current_page' => $page->currentPage(),
                'last_page' => $page->lastPage(),
                'per_page' => $page->perPage(),
                'total' => $page->total(),
                'from' => $page->firstItem(),
                'to' => $page->lastItem(),
            ],
        ];
    }
}
