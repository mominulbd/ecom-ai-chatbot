<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Admin\Admins;

use App\Enums\PlatformRole;
use App\Exceptions\DomainException;
use App\Models\PlatformAdmin;
use App\Models\User;

/**
 * Guard rails for admin user management: Super Admin only, never on yourself, and the last active
 * Super Admin can never be demoted or deactivated.
 */
final class AdminGuard
{
    public static function assertSuperAdmin(User $actor): void
    {
        $row = PlatformAdmin::query()->where('user_id', $actor->getKey())->first();
        // A flagged admin without a role row uses config('admin_permissions.fallback_role') (legacy seeds).
        $isSuper = $row === null ? self::legacyIsSuperAdmin() : $row->isSuperAdmin();

        if (! $actor->is_platform_admin || ! $isSuper) {
            throw DomainException::make('SUPER_ADMIN_ONLY', __('admin_admins.errors.super_admin_only'), 403);
        }
    }

    public static function assertNotSelf(User $actor, PlatformAdmin $target): void
    {
        if ($target->user_id === $actor->getKey()) {
            throw DomainException::make('ADMIN_SELF', __('admin_admins.errors.self'), 422);
        }
    }

    /**
     * Throws when removing `$target` from the active Super Admins would leave none.
     */
    public static function assertNotLastSuperAdmin(PlatformAdmin $target): void
    {
        if (! $target->isSuperAdmin()) {
            return;
        }

        $lockedIds = PlatformAdmin::query()
            ->where('role', PlatformRole::SuperAdmin)
            ->whereNull('deactivated_at')
            ->whereKeyNot($target->getKey())
            ->whereHas('user', fn ($q) => $q->where('is_platform_admin', true))
            ->lockForUpdate() // FOR UPDATE cannot wrap an aggregate in Postgres: lock the rows, count in PHP
            ->pluck('id')
            ->all();
        $others = count($lockedIds);

        if (self::legacyIsSuperAdmin()) {
            $others += User::query()->where('is_platform_admin', true)
                ->whereDoesntHave('platformAdmin')->whereKeyNot($target->user_id)->count();
        }

        if ($others === 0) {
            throw DomainException::make('LAST_SUPER_ADMIN', __('admin_admins.errors.last_super_admin'), 422);
        }
    }

    private static function legacyIsSuperAdmin(): bool
    {
        return config('admin_permissions.fallback_role', 'super_admin') === PlatformRole::SuperAdmin->value;
    }
}
