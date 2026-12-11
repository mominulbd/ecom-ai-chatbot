<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Team;

use App\Enums\InvitationStatus;
use App\Models\Invitation;
use App\Support\Audit;
use App\Support\Tenancy\CurrentWorkspace;

final class DeclineInvitation
{
    public function handle(Invitation $invitation): void
    {
        if ($invitation->status !== InvitationStatus::Pending) {
            return;
        }

        CurrentWorkspace::runAs($invitation->workspace_id, function () use ($invitation): void {
            $invitation->forceFill(['status' => InvitationStatus::Rejected])->save();
            Audit::record('invitation.declined', $invitation, ['email' => $invitation->email]);
        });
    }
}
