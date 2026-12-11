<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Team;

use App\Enums\InvitationStatus;
use App\Enums\MemberRole;
use App\Exceptions\DomainException;
use App\Models\Invitation;
use App\Models\Membership;
use App\Models\User;
use App\Models\Workspace;
use App\Notifications\InvitationAcceptedNotification;
use App\Support\Audit;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Accepts an invitation for the signed-in user: the account email must match the invited email.
 * Joins the workspace with the invited role, makes it the current workspace, marks the email verified
 * (the invite link proves ownership of the mailbox) and notifies the inviter, owners and admins.
 */
final class AcceptInvitation
{
    public function handle(Invitation $invitation, User $user): Membership
    {
        if ($invitation->status !== InvitationStatus::Pending || $invitation->expires_at->isPast()) {
            throw DomainException::make('INVITATION_EXPIRED', __('workspace.invite.errors.expired'), 410);
        }

        if (Str::lower($invitation->email) !== Str::lower($user->email)) {
            throw DomainException::make('INVITATION_EMAIL_MISMATCH', __('workspace.invite.errors.email_mismatch', ['email' => $invitation->email]), 403);
        }

        /** @var Workspace $workspace */
        $workspace = Workspace::query()->findOrFail($invitation->workspace_id);

        $membership = DB::transaction(function () use ($invitation, $user, $workspace): Membership {
            $existing = $user->membershipIn($workspace);
            $membership = $existing ?? $workspace->addMember($user, $invitation->role);

            CurrentWorkspace::bypass(fn () => Invitation::query()->whereKey($invitation->getKey())->update([
                'status' => InvitationStatus::Accepted,
                'accepted_at' => now(),
                'updated_at' => now(),
            ]));

            $user->forceFill([
                'current_workspace_id' => $workspace->getKey(),
                'email_verified_at' => $user->email_verified_at ?? now(),
            ])->save();

            CurrentWorkspace::runAs($workspace, fn () => Audit::record('invitation.accepted', $invitation, [
                'email' => $invitation->email,
                'role' => $invitation->role->value,
                'user_id' => $user->getKey(),
            ]));

            return $membership;
        });

        (new InvitationAcceptedNotification($membership))->notifyMembers(
            $workspace,
            roles: [MemberRole::Owner, MemberRole::Admin],
            exceptUserIds: [$user->getKey()],
        );

        if ($invitation->inviter_id !== null && $invitation->inviter_id !== $user->getKey()
            && ! Membership::query()->where('workspace_id', $workspace->getKey())->where('user_id', $invitation->inviter_id)
                ->whereIn('role', [MemberRole::Owner->value, MemberRole::Admin->value])->exists()) {
            User::query()->find($invitation->inviter_id)?->notify(new InvitationAcceptedNotification($membership));
        }

        return $membership;
    }
}
