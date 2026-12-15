<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Workspace\Admin;

use App\Http\Requests\Workspace\Admin\StartImpersonationRequest;
use App\Http\Resources\Workspace\Admin\AuditLogResource;
use App\Http\Resources\Workspace\Admin\ImpersonationSessionResource;
use App\Models\AuditLog;
use App\Models\ImpersonationSession;
use App\Models\User;
use App\Models\Workspace;
use App\Services\Workspace\AdminStats;
use App\Services\Workspace\Impersonation;
use App\Support\Platform\AdminAccess;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Response;

/**
 * Support impersonation: start (Figma 34:127407), stop/end, and the session log (34:127840).
 */
class ImpersonationController extends AdminController
{
    public function index(Request $request): Response
    {
        return AdminStats::platform(function () use ($request): Response {
            $since = now()->subDays(30);
            $sessions = ImpersonationSession::query()
                ->with(['admin:id,name,email', 'admin.platformAdmin:id,user_id,role', 'workspace:id,name,slug'])
                ->addSelect(['page_views' => AuditLog::query()->selectRaw('count(*)')
                    ->whereColumn('audit_logs.impersonation_id', 'impersonation_sessions.id')
                    ->where('action', 'impersonation.page_view')])
                ->orderByRaw('(ended_at is null and expires_at > now()) desc')
                ->latest('started_at')
                ->paginate(20)->withQueryString();

            $selectedId = $request->query('session', $sessions->first()?->id);
            $selected = $selectedId ? ImpersonationSession::query()->with(['admin:id,name,email', 'workspace:id,name,slug'])->whereKey($selectedId)->first() : null;

            $stats = DB::table('impersonation_sessions')->where('started_at', '>=', $since)
                ->selectRaw("count(*) as total, count(*) filter (where mode = 'read_only') as read_only, count(*) filter (where mode = 'write') as write,
                    avg(extract(epoch from (coalesce(ended_at, least(expires_at, now())) - started_at))) as avg_sec")->first();

            return $this->render('admin/impersonation/index', [
                'sessions' => ImpersonationSessionResource::collection($sessions),
                'selected' => $selected ? ImpersonationSessionResource::make($selected)->resolve() : null,
                'page_views' => $selected ? AuditLogResource::collection(AuditLog::query()->where('impersonation_id', $selected->id)
                    ->oldest('created_at')->limit(100)->get())->resolve() : [],
                'stats' => [
                    'total_30d' => (int) $stats->total,
                    'read_only_30d' => (int) $stats->read_only,
                    'write_30d' => (int) $stats->write,
                    'avg_duration_sec' => (int) round((float) $stats->avg_sec),
                    'active' => ImpersonationSession::query()->whereNull('ended_at')->where('expires_at', '>', now())->count(),
                    'active_admins' => ImpersonationSession::query()->whereNull('ended_at')->where('expires_at', '>', now())
                        ->with('admin:id,name')->get()->pluck('admin.name')->filter()->unique()->values(),
                ],
                'current_session_id' => Impersonation::active($request)?->id,
            ]);
        });
    }

    public function store(StartImpersonationRequest $request, Workspace $workspace): RedirectResponse
    {
        /** @var User $admin */
        $admin = $request->user();

        AdminStats::platform(fn () => Impersonation::start($request, $admin, $workspace, $request->payload()));

        return redirect()->route('dashboard')->with('toast', [
            'type' => 'info',
            'message' => __('admin.impersonation.started', ['name' => $workspace->name]),
        ]);
    }

    /** End the admin's own current session (the shell banner's "End session"). */
    public function stop(Request $request): RedirectResponse
    {
        $session = Impersonation::active($request);

        if ($session === null) {
            return redirect()->route('admin.impersonation.index');
        }

        AdminStats::platform(fn () => Impersonation::end($request, $session));

        return redirect()->route('admin.tenants.show', $session->workspace_id)
            ->with('toast', __('admin.impersonation.ended'));
    }

    /** End any session (own sessions, or any with `approve` on impersonation, i.e. Super Admin). */
    public function end(Request $request, ImpersonationSession $session): RedirectResponse
    {
        /** @var User $admin */
        $admin = $request->user();

        abort_unless(
            $session->admin_user_id === $admin->id || AdminAccess::canApprove($admin, 'impersonation'),
            403,
        );

        AdminStats::platform(fn () => Impersonation::end($request, $session, $session->admin_user_id === $admin->id ? 'admin' : 'super_admin'));

        return back()->with('toast', __('admin.impersonation.ended'));
    }
}
