<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Admin\Settings;

use App\Enums\PlatformRole;
use App\Exceptions\DomainException;
use App\Models\User;
use App\Support\Platform\PlatformSetting;
use Illuminate\Support\Facades\DB;

/**
 * Save one or more platform settings (Admin → Platform settings). Super Admin only (also enforced here,
 * not just in the request), one reason for the whole batch, all-or-nothing. Each changed key gets a
 * history row and an audit entry; unchanged keys are skipped.
 */
final class UpdatePlatformSettings
{
    public static function canEdit(?User $user): bool
    {
        return $user !== null && $user->is_platform_admin
            && $user->platformAdmin()->first()?->role === PlatformRole::SuperAdmin;
    }

    /**
     * @param  array<string, mixed>  $values  setting key => new value
     * @return list<string> the keys that changed
     */
    public function handle(User $actor, array $values, string $reason): array
    {
        if (! self::canEdit($actor)) {
            throw DomainException::make('FORBIDDEN', __('admin_settings.forbidden'), 403);
        }

        $registry = PlatformSetting::registry();
        $unknown = array_diff(array_keys($values), array_keys($registry));
        if ($unknown !== []) {
            throw DomainException::make('UNKNOWN_SETTING', __('admin_settings.unknown', ['key' => implode(', ', $unknown)]), 422);
        }

        return DB::transaction(function () use ($actor, $values, $reason): array {
            $changed = [];
            foreach ($values as $key => $value) {
                if (PlatformSetting::set($key, $value, $actor, $reason)) {
                    $changed[] = $key;
                }
            }

            return $changed;
        });
    }
}
