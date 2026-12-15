<?php

declare(strict_types=1);

namespace App\Listeners\Core;

use App\Models\User;
use Illuminate\Auth\Events\Login;

/**
 * Stamps users.last_login_at on every session login (Fortify password, 2FA, passkey, admin invite).
 * API and Google sign-ins stamp it themselves. Auto-discovered (app/Listeners).
 */
final class StampLastLogin
{
    public function handle(Login $event): void
    {
        if ($event->user instanceof User) {
            $event->user->forceFill(['last_login_at' => now()])->saveQuietly();
        }
    }
}
