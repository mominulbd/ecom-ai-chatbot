<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Admin\Admins;

use App\Enums\ActorType;
use App\Enums\InvitationStatus;
use App\Exceptions\DomainException;
use App\Mail\Workspace\AdminInvitationMail;
use App\Models\PlatformAdminInvitation;
use App\Models\User;
use App\Support\Audit;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;

/**
 * Re-send a pending admin invite with a fresh token and a new 7-day expiry (the old link stops working).
 */
final class ResendAdminInvite
{
    public function handle(User $actor, PlatformAdminInvitation $invitation): PlatformAdminInvitation
    {
        AdminGuard::assertSuperAdmin($actor);

        if ($invitation->status !== InvitationStatus::Pending) {
            throw DomainException::make('INVITE_NOT_PENDING', __('admin_admins.errors.invite_not_pending'), 409);
        }

        $token = Str::random(48);
        $invitation->forceFill([
            'token' => hash('sha256', $token),
            'expires_at' => now()->addDays(PlatformAdminInvitation::TTL_DAYS),
            'last_sent_at' => now(),
            'invited_by' => $actor->getKey(),
        ])->save();

        Audit::record('admin.admin_invite_resent', $invitation, ['email' => $invitation->email, 'role' => $invitation->role->value],
            actor: ActorType::PlatformAdmin);

        Mail::to($invitation->email)->send(new AdminInvitationMail($invitation->setRelation('inviter', $actor), $token));

        return $invitation;
    }
}
