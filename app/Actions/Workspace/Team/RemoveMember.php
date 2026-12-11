<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Team;

use App\Exceptions\DomainException;
use App\Models\Conversation;
use App\Models\Membership;
use App\Models\User;
use App\Support\Audit;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\DB;

/**
 * Removes a member: their open conversations go back to the shared queue and their current workspace is cleared.
 */
final class RemoveMember
{
    public function handle(User $actor, Membership $membership): void
    {
        if ($membership->user_id === $actor->getKey()) {
            throw DomainException::make('SELF_REMOVE', __('workspace.team.errors.self_remove'), 403);
        }

        TeamRules::assertCanManage(CurrentWorkspace::role() ?? $actor->roleIn($membership->workspace_id), $membership->role);

        self::detach($membership, 'member.removed');
    }

    /** Shared by RemoveMember and LeaveWorkspace. */
    public static function detach(Membership $membership, string $auditAction): void
    {
        DB::transaction(function () use ($membership, $auditAction): void {
            CurrentWorkspace::runAs($membership->workspace_id, function () use ($membership): void {
                Conversation::query()->where('assignee_user_id', $membership->user_id)->update(['assignee_user_id' => null]);
            });

            User::query()->whereKey($membership->user_id)->where('current_workspace_id', $membership->workspace_id)
                ->update(['current_workspace_id' => null]);

            Audit::record($auditAction, $membership, [
                'user_id' => $membership->user_id,
                'role' => $membership->role->value,
            ], workspaceId: $membership->workspace_id);

            $membership->delete();
        });
    }
}
