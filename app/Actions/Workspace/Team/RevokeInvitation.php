<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Team;

use App\Enums\InvitationStatus;
use App\Exceptions\DomainException;
use App\Models\Invitation;
use App\Support\Audit;

final class RevokeInvitation
{
    public function handle(Invitation $invitation): Invitation
    {
        if ($invitation->status !== InvitationStatus::Pending) {
            throw DomainException::make('INVITATION_NOT_PENDING', __('workspace.team.errors.not_pending'), 409);
        }

        $invitation->forceFill(['status' => InvitationStatus::Canceled])->save();
        Audit::record('invitation.revoked', $invitation, ['email' => $invitation->email, 'role' => $invitation->role->value]);

        return $invitation;
    }
}
