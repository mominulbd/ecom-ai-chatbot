<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Admin\Admins;

use App\Enums\ActorType;
use App\Enums\InvitationStatus;
use App\Exceptions\DomainException;
use App\Models\PlatformAdminInvitation;
use App\Models\User;
use App\Support\Audit;

/**
 * Cancel a pending admin invite (its link stops working).
 */
final class CancelAdminInvite
{
    public function handle(User $actor, PlatformAdminInvitation $invitation): PlatformAdminInvitation
    {
        AdminGuard::assertSuperAdmin($actor);

        if ($invitation->status !== InvitationStatus::Pending) {
            throw DomainException::make('INVITE_NOT_PENDING', __('admin_admins.errors.invite_not_pending'), 409);
        }

        $invitation->forceFill(['status' => InvitationStatus::Canceled])->save();

        Audit::record('admin.admin_invite_canceled', $invitation, ['email' => $invitation->email, 'role' => $invitation->role->value],
            actor: ActorType::PlatformAdmin);

        return $invitation;
    }
}
