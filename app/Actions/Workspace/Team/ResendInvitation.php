<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Team;

use App\Enums\InvitationStatus;
use App\Exceptions\DomainException;
use App\Mail\Workspace\InvitationMail;
use App\Models\Invitation;
use App\Models\User;
use App\Models\Workspace;
use App\Support\Audit;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;

/**
 * Re-sends a pending (or expired) invitation with a fresh token and a new 7-day expiry. Max once a minute.
 */
final class ResendInvitation
{
    public function handle(Workspace $workspace, User $actor, Invitation $invitation): Invitation
    {
        if ($invitation->status !== InvitationStatus::Pending) {
            throw DomainException::make('INVITATION_NOT_PENDING', __('workspace.team.errors.not_pending'), 409);
        }

        if ($invitation->updated_at !== null && $invitation->updated_at->gt(now()->subMinute())) {
            throw DomainException::make('RATE_LIMITED', __('workspace.team.errors.resend_wait'), 429);
        }

        $token = Str::random(48);
        $invitation->forceFill([
            'token' => hash('sha256', $token),
            'expires_at' => now()->addDays(TeamRules::INVITATION_TTL_DAYS),
        ])->save();

        Audit::record('invitation.resent', $invitation, ['email' => $invitation->email]);

        Mail::to($invitation->email)->send(new InvitationMail($invitation->loadMissing('inviter'), $workspace, $token));

        return $invitation;
    }
}
