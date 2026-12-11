<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Workspace;

use App\Actions\Workspace\Team\ChangeMemberRole;
use App\Actions\Workspace\Team\InviteMembers;
use App\Actions\Workspace\Team\LeaveWorkspace;
use App\Actions\Workspace\Team\RemoveMember;
use App\Actions\Workspace\Team\ResendInvitation;
use App\Actions\Workspace\Team\RevokeInvitation;
use App\Actions\Workspace\Team\TeamOverview;
use App\Actions\Workspace\Team\TransferOwnership;
use App\Http\Controllers\Controller;
use App\Http\Requests\Workspace\InviteMembersRequest;
use App\Http\Requests\Workspace\TransferOwnershipRequest;
use App\Http\Requests\Workspace\UpdateMemberRoleRequest;
use App\Http\Resources\Workspace\InvitationResource;
use App\Http\Resources\Workspace\TeamMemberResource;
use App\Models\AuditLog;
use App\Models\Invitation;
use App\Models\Membership;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Team page (Figma 13 Team): members, invitations, roles & permissions, team audit log.
 */
class TeamController extends Controller
{
    public function index(Request $request, TeamOverview $overview): Response
    {
        Gate::authorize('access-workspace');

        $workspace = CurrentWorkspace::get();
        $members = $overview->members($workspace);
        $canManage = $request->user()->can('manage-team');
        $invitations = $canManage ? $overview->pendingInvitations() : collect();

        return Inertia::render('workspace/team/index', [
            'members' => TeamMemberResource::collection($members),
            'invitations' => InvitationResource::collection($invitations),
            'summary' => $overview->summary($workspace, $members, $invitations->count()),
            'can' => [
                'manage' => $canManage,
                'owner' => $request->user()->can('owner-workspace'),
            ],
            'audit' => Inertia::defer(fn () => $canManage ? AuditLog::query()
                ->where('workspace_id', $workspace->getKey())
                ->where(fn ($q) => $q->where('action', 'like', 'member.%')
                    ->orWhere('action', 'like', 'invitation.%')
                    ->orWhere('action', 'workspace.ownership_transferred'))
                ->with('actor:id,name')
                ->latest('created_at')
                ->limit(50)
                ->get()
                ->map(fn (AuditLog $log): array => [
                    'id' => $log->id,
                    'action' => $log->action,
                    'actor' => $log->actor?->name,
                    'meta' => $log->diff ?? [],
                    'created_at' => $log->created_at->toIso8601String(),
                ]) : []),
        ]);
    }

    public function invite(InviteMembersRequest $request, InviteMembers $invite): RedirectResponse
    {
        $invitations = $invite->handle(CurrentWorkspace::get(), $request->user(), $request->emails(), $request->role());

        return back()->with('toast', trans_choice('workspace.team.toasts.invited', $invitations->count(), ['count' => $invitations->count()]));
    }

    public function resendInvitation(Request $request, Invitation $invitation, ResendInvitation $resend): RedirectResponse
    {
        Gate::authorize('manage-team');
        $resend->handle(CurrentWorkspace::get(), $request->user(), $invitation);

        return back()->with('toast', __('workspace.team.toasts.resent', ['email' => $invitation->email]));
    }

    public function revokeInvitation(Invitation $invitation, RevokeInvitation $revoke): RedirectResponse
    {
        Gate::authorize('manage-team');
        $revoke->handle($invitation);

        return back()->with('toast', __('workspace.team.toasts.revoked'));
    }

    public function updateRole(UpdateMemberRoleRequest $request, Membership $teamMember, ChangeMemberRole $change): RedirectResponse
    {
        $change->handle($request->user(), $teamMember, $request->role());

        return back()->with('toast', __('workspace.team.toasts.role_changed', ['name' => $teamMember->user->name]));
    }

    public function remove(Request $request, Membership $teamMember, RemoveMember $remove): RedirectResponse
    {
        Gate::authorize('manage-team');
        $name = $teamMember->user->name;
        $remove->handle($request->user(), $teamMember);

        return back()->with('toast', __('workspace.team.toasts.removed', ['name' => $name]));
    }

    public function leave(Request $request, LeaveWorkspace $leave): RedirectResponse
    {
        $workspace = CurrentWorkspace::get();
        $leave->handle($workspace, $request->user());

        return to_route('dashboard')->with('toast', __('workspace.team.toasts.left', ['workspace' => $workspace->name]));
    }

    public function transferOwnership(TransferOwnershipRequest $request, TransferOwnership $transfer): RedirectResponse
    {
        $target = $transfer->handle(CurrentWorkspace::get(), $request->user(), $request->target());

        return back()->with('toast', __('workspace.team.toasts.transferred', ['name' => $target->user->name]));
    }
}
