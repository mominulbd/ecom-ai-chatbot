<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Workspace\Admin;

use App\Actions\Workspace\Admin\Admins\CancelAdminInvite;
use App\Actions\Workspace\Admin\Admins\ChangeAdminRole;
use App\Actions\Workspace\Admin\Admins\DeactivateAdmin;
use App\Actions\Workspace\Admin\Admins\InviteAdmin;
use App\Actions\Workspace\Admin\Admins\ReactivateAdmin;
use App\Actions\Workspace\Admin\Admins\ResendAdminInvite;
use App\Actions\Workspace\Admin\Admins\RevokeAdminSessions;
use App\Enums\PlatformRole;
use App\Http\Requests\Workspace\Admin\Admins\AdminReasonRequest;
use App\Http\Requests\Workspace\Admin\Admins\ChangeAdminRoleRequest;
use App\Http\Requests\Workspace\Admin\Admins\InviteAdminRequest;
use App\Http\Resources\Workspace\Admin\PlatformAdminInvitationResource;
use App\Http\Resources\Workspace\Admin\PlatformAdminResource;
use App\Models\PlatformAdmin;
use App\Models\PlatformAdminInvitation;
use App\Models\User;
use App\Services\Workspace\AdminPermissionMatrix;
use App\Services\Workspace\AdminStats;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Query\Builder as QueryBuilder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Response;

/**
 * Admin users & roles (§6.3 #23; Figma 40:31425 list, 40:34152 invite, 40:32259 permission matrix).
 * Every mutation is Super Admin only (enforced in the actions), reason-bearing and audited.
 */
class AdminUserController extends AdminController
{
    /** One-line summaries for the invite dialog's role picker (§6.2). */
    public const array ROLE_SUMMARIES = [
        'super_admin' => 'Everything, including admin users, plans and pricing, feature flags and destructive actions.',
        'support' => 'Tenants (read), impersonation read-only, tickets, channel health, delivery failures, announcements (draft).',
        'billing' => 'Subscriptions, payments, invoices, refunds, manual payment marking, credit adjustments up to a limit.',
        'ai_reviewer' => 'AI quality review queue, eval sets and labels; conversations only within assigned review items.',
        'content_manager' => 'Video tutorial CMS, announcements, help articles.',
        'engineer' => 'System health, webhook monitor, DLQ replay, non-pricing feature flags, read-only tenants.',
        'auditor' => 'Audit logs and reports, read-only, no tenant data.',
    ];

    public function index(Request $request): Response
    {
        /** @var User $me */
        $me = $request->user();

        return AdminStats::platform(function () use ($request, $me): Response {
            $admins = $this->adminsQuery()->get();
            [$active, $deactivated] = $admins->partition(fn (PlatformAdmin $a): bool => $a->deactivated_at === null);

            $invites = PlatformAdminInvitation::query()->pending()->with('inviter:id,name')
                ->orderByDesc('created_at')->get();

            $myRow = $admins->firstWhere('user_id', $me->id);
            $tab = in_array($request->query('tab'), ['users', 'invites', 'deactivated'], true) ? $request->query('tab') : 'users';

            return $this->render('admin/admins/index', [
                'tab' => $tab,
                'admins' => PlatformAdminResource::collection($active->values())->resolve($request),
                'deactivated' => PlatformAdminResource::collection($deactivated->values())->resolve($request),
                'invites' => PlatformAdminInvitationResource::collection($invites)->resolve($request),
                'counts' => [
                    'users' => $active->count(),
                    'roles' => count(PlatformRole::cases()),
                    'invites' => $invites->count(),
                    'deactivated' => $deactivated->count(),
                    'without_2fa' => $active->filter(fn (PlatformAdmin $a): bool => $a->user?->two_factor_confirmed_at === null)->count(),
                    'sessions' => (int) $active->sum(fn (PlatformAdmin $a): int => (int) $a->getAttribute('sessions_count')),
                ],
                'roles' => $this->roleOptions(),
                'me' => [
                    'user_id' => (string) $me->id,
                    'is_super_admin' => $myRow?->isSuperAdmin() ?? ($me->is_platform_admin && config('admin_permissions.fallback_role', 'super_admin') === 'super_admin'),
                ],
                'security' => [
                    'require_2fa' => (bool) config('admin.require_2fa', true),
                    'session_hours' => (float) config('admin.session_hours', 8),
                    'ip_allowlist' => count(array_filter((array) config('admin.ip_allowlist', []))) > 0
                        || (is_string(config('admin.ip_allowlist')) && trim((string) config('admin.ip_allowlist')) !== ''),
                    'invite_days' => PlatformAdminInvitation::TTL_DAYS,
                ],
            ]);
        });
    }

    public function roles(Request $request): Response
    {
        return AdminStats::platform(fn (): Response => $this->render('admin/admins/roles', [
            'matrix' => AdminPermissionMatrix::build(),
            'counts' => PlatformAdmin::query()->whereNull('deactivated_at')
                ->selectRaw('role, count(*) as n')->groupBy('role')->pluck('n', 'role')
                ->map(fn ($n): int => (int) $n)->all(),
        ]));
    }

    public function invite(InviteAdminRequest $request, InviteAdmin $action): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        $invitation = AdminStats::platform(fn () => $action->handle(
            $user,
            (string) $request->validated('email'),
            PlatformRole::from((string) $request->validated('role')),
            $request->validated('reason'),
        ));

        return to_route('admin.admins.index', ['tab' => 'invites'])
            ->with('toast', __('admin_admins.toasts.invited', ['email' => $invitation->email]));
    }

    public function resendInvite(Request $request, PlatformAdminInvitation $invitation, ResendAdminInvite $action): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        $action->handle($user, $invitation);

        return back()->with('toast', __('admin_admins.toasts.resent', ['email' => $invitation->email]));
    }

    public function cancelInvite(Request $request, PlatformAdminInvitation $invitation, CancelAdminInvite $action): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        $action->handle($user, $invitation);

        return back()->with('toast', ['type' => 'info', 'message' => __('admin_admins.toasts.canceled', ['email' => $invitation->email])]);
    }

    public function updateRole(ChangeAdminRoleRequest $request, PlatformAdmin $admin, ChangeAdminRole $action): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        $role = PlatformRole::from((string) $request->validated('role'));
        $action->handle($user, $admin, $role, (string) $request->validated('reason'));

        return back()->with('toast', __('admin_admins.toasts.role_changed', [
            'name' => $admin->user->name ?? 'Admin',
            'role' => __('admin_admins.roles.'.$role->value),
        ]));
    }

    public function deactivate(AdminReasonRequest $request, PlatformAdmin $admin, DeactivateAdmin $action): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        $action->handle($user, $admin, (string) $request->validated('reason'));

        return back()->with('toast', __('admin_admins.toasts.deactivated', ['name' => $admin->user->name ?? 'Admin']));
    }

    public function reactivate(AdminReasonRequest $request, PlatformAdmin $admin, ReactivateAdmin $action): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        $action->handle($user, $admin, (string) $request->validated('reason'));

        return back()->with('toast', __('admin_admins.toasts.reactivated', ['name' => $admin->user->name ?? 'Admin']));
    }

    public function revokeSessions(AdminReasonRequest $request, PlatformAdmin $admin, RevokeAdminSessions $action): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        $count = $action->handle($user, $admin, $request->validated('reason'), $request->hasSession() ? $request->session()->getId() : null);

        return back()->with('toast', trans_choice('admin_admins.toasts.sessions_revoked', $count, [
            'count' => $count,
            'name' => $admin->user->name ?? 'Admin',
        ]));
    }

    /**
     * @return Builder<PlatformAdmin>
     */
    private function adminsQuery(): Builder
    {
        $activeSince = now()->subMinutes((int) config('session.lifetime', 120))->getTimestamp();

        return PlatformAdmin::query()
            ->with('user:id,name,email,avatar_url,last_login_at,two_factor_confirmed_at,is_platform_admin')
            ->whereHas('user')
            ->select('platform_admins.*')
            ->selectSub(fn (QueryBuilder $q) => $q->from('sessions')->selectRaw('count(*)')
                ->whereColumn('sessions.user_id', 'platform_admins.user_id')->where('last_activity', '>=', $activeSince), 'sessions_count')
            ->selectSub(fn (QueryBuilder $q) => $q->from('sessions')->selectRaw('max(last_activity)')
                ->whereColumn('sessions.user_id', 'platform_admins.user_id'), 'last_activity')
            ->selectSub(fn (QueryBuilder $q) => $q->from('passkeys')->selectRaw('count(*)')
                ->whereColumn('passkeys.user_id', 'platform_admins.user_id'), 'passkeys_count')
            ->orderByRaw("case when role = 'super_admin' then 0 else 1 end")
            ->orderBy('created_at');
    }

    /**
     * @return list<array{value: string, label: string, description: string}>
     */
    private function roleOptions(): array
    {
        return array_map(fn (PlatformRole $r): array => [
            'value' => $r->value,
            'label' => __('admin_admins.roles.'.$r->value),
            'description' => self::ROLE_SUMMARIES[$r->value],
        ], PlatformRole::cases());
    }
}
