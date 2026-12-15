<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Admin\Admins;

use App\Enums\ActorType;
use App\Exceptions\DomainException;
use App\Models\PlatformAdmin;
use App\Models\User;
use App\Support\Audit;
use Illuminate\Support\Facades\DB;

/**
 * Deactivate an admin (Super Admin only, reason required, audited): they lose admin console access at
 * once and all their sessions are revoked. Never yourself, never the last active Super Admin.
 */
final class DeactivateAdmin
{
    public function handle(User $actor, PlatformAdmin $target, string $reason): PlatformAdmin
    {
        AdminGuard::assertSuperAdmin($actor);
        AdminGuard::assertNotSelf($actor, $target);

        if (! $target->isActive()) {
            throw DomainException::make('ALREADY_DEACTIVATED', __('admin_admins.errors.already_deactivated'), 409);
        }

        return DB::transaction(function () use ($actor, $target, $reason): PlatformAdmin {
            AdminGuard::assertNotLastSuperAdmin($target);

            $target->forceFill([
                'deactivated_at' => now(),
                'deactivated_reason' => $reason,
                'deactivated_by' => $actor->getKey(),
            ])->save();

            $sessions = RevokeAdminSessions::revoke($target, audit: false);

            Audit::record('admin.admin_deactivated', $target, ['user_id' => $target->user_id, 'role' => $target->role->value, 'sessions_revoked' => $sessions],
                reason: $reason, actor: ActorType::PlatformAdmin);

            return $target;
        });
    }
}
