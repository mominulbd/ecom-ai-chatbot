<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Settings;

use App\Enums\ChannelStatus;
use App\Enums\InvitationStatus;
use App\Exceptions\DomainException;
use App\Models\Channel;
use App\Models\Invitation;
use App\Models\Membership;
use App\Models\User;
use App\Models\Workspace;
use App\Support\Audit;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\DB;

/**
 * Owner-only soft delete of a workspace: channels are disconnected, pending invitations cancelled, every member
 * whose current workspace it was is moved to another of their workspaces (or none → onboarding). Data is purged
 * later by retention jobs.
 *
 * Returns the workspace the acting user lands in (null = none left, go to onboarding).
 */
final class DeleteWorkspace
{
    public function handle(Workspace $workspace, User $actor, string $confirmName): ?Workspace
    {
        if ($actor->roleIn($workspace)?->isOwner() !== true) {
            throw DomainException::make('FORBIDDEN', __('workspace.settings.delete.owner_only'), 403);
        }

        if (request()->hasSession() && request()->session()->has('impersonation_id')) {
            throw DomainException::make('FORBIDDEN', __('workspace.settings.delete.not_in_support_session'), 403);
        }

        if (trim($confirmName) !== trim($workspace->name)) {
            throw DomainException::make('VALIDATION_FAILED', __('workspace.settings.delete.name_mismatch'), 422, [
                'confirm_name' => [__('workspace.settings.delete.name_mismatch')],
            ]);
        }

        DB::transaction(function () use ($workspace): void {
            CurrentWorkspace::runAs($workspace, function () use ($workspace): void {
                Channel::query()->where('status', '!=', ChannelStatus::Disconnected)->update(['status' => ChannelStatus::Disconnected]);
                Invitation::query()->where('status', InvitationStatus::Pending)->update(['status' => InvitationStatus::Canceled]);

                Audit::record('workspace.deleted', $workspace, ['name' => $workspace->name, 'slug' => $workspace->slug], workspaceId: $workspace->id);
            });

            $workspace->delete();

            $memberIds = Membership::query()->where('workspace_id', $workspace->id)->pluck('user_id');

            User::query()->whereIn('id', $memberIds)->where('current_workspace_id', $workspace->id)
                ->each(function (User $user) use ($workspace): void {
                    $next = Membership::query()
                        ->where('user_id', $user->id)
                        ->where('workspace_id', '!=', $workspace->id)
                        ->whereHas('workspace')
                        ->orderBy('created_at')
                        ->value('workspace_id');

                    $user->forceFill(['current_workspace_id' => $next])->saveQuietly();
                });
        });

        $actor->refresh();

        return $actor->current_workspace_id !== null ? Workspace::query()->find($actor->current_workspace_id) : null;
    }
}
