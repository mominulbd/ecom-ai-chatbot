<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Admin\Admins;

use App\Enums\ActorType;
use App\Exceptions\DomainException;
use App\Models\PlatformAdmin;
use App\Models\User;
use App\Support\Audit;

/**
 * Reactivate a deactivated admin with their previous role (Super Admin only, reason required, audited).
 */
final class ReactivateAdmin
{
    public function handle(User $actor, PlatformAdmin $target, string $reason): PlatformAdmin
    {
        AdminGuard::assertSuperAdmin($actor);
        AdminGuard::assertNotSelf($actor, $target);

        if ($target->isActive()) {
            throw DomainException::make('NOT_DEACTIVATED', __('admin_admins.errors.not_deactivated'), 409);
        }

        $target->forceFill(['deactivated_at' => null, 'deactivated_reason' => null, 'deactivated_by' => null])->save();
        User::query()->whereKey($target->user_id)->update(['is_platform_admin' => true]);

        Audit::record('admin.admin_reactivated', $target, ['user_id' => $target->user_id, 'role' => $target->role->value],
            reason: $reason, actor: ActorType::PlatformAdmin);

        return $target;
    }
}
