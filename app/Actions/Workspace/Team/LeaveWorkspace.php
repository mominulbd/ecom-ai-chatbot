<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Team;

use App\Enums\MemberRole;
use App\Exceptions\DomainException;
use App\Models\User;
use App\Models\Workspace;

/**
 * The acting user leaves the workspace. The owner must transfer ownership first.
 */
final class LeaveWorkspace
{
    public function handle(Workspace $workspace, User $actor): void
    {
        $membership = $actor->membershipIn($workspace)
            ?? throw DomainException::make('NOT_MEMBER', __('workspace.team.errors.not_member'), 404);

        if ($membership->role === MemberRole::Owner) {
            throw DomainException::make('OWNER_CANNOT_LEAVE', __('workspace.team.errors.owner_leave'), 409);
        }

        RemoveMember::detach($membership, 'member.left');
    }
}
