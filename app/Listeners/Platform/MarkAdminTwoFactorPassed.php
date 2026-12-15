<?php

declare(strict_types=1);

namespace App\Listeners\Platform;

use App\Models\User;
use App\Support\Platform\AdminSecurity;
use Laravel\Fortify\Events\TwoFactorAuthenticationConfirmed;
use Laravel\Fortify\Events\ValidTwoFactorAuthenticationCodeProvided;
use Laravel\Passkeys\Events\PasskeyVerified;

/**
 * Remembers in the session that this login passed a second factor (a valid 2FA code at the Fortify challenge,
 * a confirmed 2FA setup, or a passkey), so EnsureAdminSecurity lets a platform admin into the console.
 * Auto-discovered (app/Listeners).
 */
final class MarkAdminTwoFactorPassed
{
    public function handle(ValidTwoFactorAuthenticationCodeProvided|TwoFactorAuthenticationConfirmed|PasskeyVerified $event): void
    {
        $user = $event->user;

        if (! $user instanceof User || ! $user->is_platform_admin) {
            return;
        }

        $request = request();

        if (! $request->hasSession()) {
            return;
        }

        AdminSecurity::markTwoFactorPassed($request->session(), $user);
    }
}
