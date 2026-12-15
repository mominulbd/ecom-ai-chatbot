<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Admin\Admins;

use App\Enums\ActorType;
use App\Models\PlatformAdmin;
use App\Models\User;
use App\Support\Audit;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Sign an admin out everywhere: deletes their rows in the `sessions` table (SESSION_DRIVER=database),
 * rotates the remember-me token and revokes API tokens. Revoking your own sessions keeps the current one.
 * Returns the number of web sessions removed.
 */
final class RevokeAdminSessions
{
    public function handle(User $actor, PlatformAdmin $target, ?string $reason = null, ?string $keepSessionId = null, bool $audit = true): int
    {
        AdminGuard::assertSuperAdmin($actor);

        return self::revoke($target, $target->user_id === $actor->getKey() ? $keepSessionId : null, $reason, $audit);
    }

    /**
     * Without the Super Admin check (used by DeactivateAdmin, which has already checked).
     */
    public static function revoke(PlatformAdmin $target, ?string $keepSessionId = null, ?string $reason = null, bool $audit = true): int
    {
        $count = DB::table('sessions')->where('user_id', $target->user_id)
            ->when($keepSessionId, fn ($q) => $q->where('id', '!=', $keepSessionId))
            ->delete();

        $user = User::query()->find($target->user_id);
        if ($user !== null) {
            if ($keepSessionId === null) {
                $user->forceFill(['remember_token' => Str::random(60)])->saveQuietly();
            }
            $user->tokens()->delete();
        }

        if ($audit) {
            Audit::record('admin.admin_sessions_revoked', $target, ['user_id' => $target->user_id, 'sessions' => $count],
                reason: $reason, actor: ActorType::PlatformAdmin);
        }

        return $count;
    }
}
