<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Workspace;

use App\Actions\Workspace\Team\ChangeMemberRole;
use App\Actions\Workspace\Team\LeaveWorkspace;
use App\Actions\Workspace\Team\RemoveMember;
use App\Actions\Workspace\Team\TeamOverview;
use App\Actions\Workspace\Team\TransferOwnership;
use App\Http\Controllers\Controller;
use App\Http\Requests\Workspace\TransferOwnershipRequest;
use App\Http\Requests\Workspace\UpdateMemberRoleRequest;
use App\Http\Resources\Workspace\TeamMemberResource;
use App\Models\Membership;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;

/**
 * Team members of the current workspace.
 *
 * @tags Team
 */
class TeamController extends Controller
{
    /**
     * List members.
     *
     * Owner first, then admins, then agents. Includes `summary` (members, pending invitations, seat limit, online).
     */
    public function index(Request $request, TeamOverview $overview): AnonymousResourceCollection
    {
        Gate::authorize('access-workspace');
        $workspace = CurrentWorkspace::get();
        $members = $overview->members($workspace);

        return TeamMemberResource::collection($members)->additional([
            'summary' => $overview->summary($workspace, $members, $overview->pendingInvitations()->count()),
        ]);
    }

    /**
     * Change a member's role.
     *
     * Owner: any member except themselves. Admin: may promote agents only. The owner role cannot be granted here.
     */
    public function update(UpdateMemberRoleRequest $request, Membership $teamMember, ChangeMemberRole $change): TeamMemberResource
    {
        return TeamMemberResource::make($change->handle($request->user(), $teamMember, $request->role())->load('user'));
    }

    /**
     * Remove a member.
     *
     * Their assigned conversations return to the shared queue.
     */
    public function destroy(Request $request, Membership $teamMember, RemoveMember $remove): Response
    {
        Gate::authorize('manage-team');
        $remove->handle($request->user(), $teamMember);

        return response()->noContent();
    }

    /**
     * Leave the workspace.
     *
     * The owner must transfer ownership first (409 `OWNER_CANNOT_LEAVE`).
     */
    public function leave(Request $request, LeaveWorkspace $leave): Response
    {
        $leave->handle(CurrentWorkspace::get(), $request->user());

        return response()->noContent();
    }

    /**
     * Transfer ownership.
     *
     * Owner only. The new owner must be a member; the previous owner becomes an admin. `confirm_name` must equal the workspace name.
     */
    public function transfer(TransferOwnershipRequest $request, TransferOwnership $transfer): TeamMemberResource
    {
        return TeamMemberResource::make($transfer->handle(CurrentWorkspace::get(), $request->user(), $request->target())->load('user'));
    }
}
