<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Team;

use App\Enums\MemberRole;
use App\Exceptions\DomainException;
use App\Models\Membership;
use App\Models\User;
use App\Support\Audit;
use App\Support\Tenancy\CurrentWorkspace;

final class ChangeMemberRole
{
    public function handle(User $actor, Membership $membership, MemberRole $role): Membership
    {
        if ($membership->user_id === $actor->getKey()) {
            throw DomainException::make('SELF_CHANGE', __('workspace.team.errors.self_role'), 403);
        }

        $actorRole = CurrentWorkspace::role() ?? $actor->roleIn($membership->workspace_id);
        TeamRules::assertCanManage($actorRole, $membership->role);
        TeamRules::assertCanGrant($actorRole, $role);

        if ($membership->role === $role) {
            return $membership;
        }

        $from = $membership->role;
        $membership->forceFill(['role' => $role])->save();

        Audit::record('member.role_changed', $membership, [
            'user_id' => $membership->user_id,
            'from' => $from->value,
            'to' => $role->value,
        ], workspaceId: $membership->workspace_id);

        return $membership;
    }
}
