<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Team;

use App\Enums\MemberRole;
use App\Exceptions\DomainException;
use App\Models\Membership;
use App\Models\User;
use App\Models\Workspace;
use App\Support\Audit;
use Illuminate\Support\Facades\DB;

/**
 * Owner hands the workspace to another member; the previous owner becomes an admin.
 */
final class TransferOwnership
{
    public function handle(Workspace $workspace, User $actor, Membership $target): Membership
    {
        $current = $actor->membershipIn($workspace);

        if ($current === null || $current->role !== MemberRole::Owner) {
            throw DomainException::make('FORBIDDEN', __('workspace.team.errors.owner_only'), 403);
        }

        if ($target->user_id === $actor->getKey()) {
            throw DomainException::make('SELF_CHANGE', __('workspace.team.errors.self_transfer'), 422);
        }

        DB::transaction(function () use ($workspace, $current, $target): void {
            $current->forceFill(['role' => MemberRole::Admin])->save();
            $target->forceFill(['role' => MemberRole::Owner])->save();
            $workspace->forceFill(['owner_id' => $target->user_id])->save();

            Audit::record('workspace.ownership_transferred', $workspace, [
                'from_user_id' => $current->user_id,
                'to_user_id' => $target->user_id,
            ], workspaceId: $workspace->getKey());
        });

        return $target->refresh();
    }
}
