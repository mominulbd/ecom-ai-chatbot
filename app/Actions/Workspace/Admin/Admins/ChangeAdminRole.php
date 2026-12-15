<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Admin\Admins;

use App\Enums\ActorType;
use App\Enums\PlatformRole;
use App\Exceptions\DomainException;
use App\Models\PlatformAdmin;
use App\Models\User;
use App\Support\Audit;
use Illuminate\Support\Facades\DB;

/**
 * Change an admin's role (Super Admin only, reason required, audited). Never your own role, and never
 * demote the last active Super Admin.
 */
final class ChangeAdminRole
{
    public function handle(User $actor, PlatformAdmin $target, PlatformRole $role, string $reason): PlatformAdmin
    {
        AdminGuard::assertSuperAdmin($actor);
        AdminGuard::assertNotSelf($actor, $target);

        if ($target->role === $role) {
            throw DomainException::make('SAME_ROLE', __('admin_admins.errors.same_role'), 422);
        }

        return DB::transaction(function () use ($target, $role, $reason): PlatformAdmin {
            if ($role !== PlatformRole::SuperAdmin) {
                AdminGuard::assertNotLastSuperAdmin($target);
            }

            $from = $target->role;
            $target->forceFill(['role' => $role])->save();

            Audit::record('admin.admin_role_changed', $target, ['user_id' => $target->user_id, 'from' => $from->value, 'to' => $role->value],
                reason: $reason, actor: ActorType::PlatformAdmin);

            return $target;
        });
    }
}
