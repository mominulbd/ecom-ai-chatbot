<?php

declare(strict_types=1);

namespace App\Support\Tenancy;

use App\Models\Invitation;

/**
 * Carries an invitation token through login/registration in the session.
 *
 * Core stores the token when `/register?invite=…` or `/login?invite=…` is visited or when the register
 * form posts `invite_token`. The workspace feature accepts it after sign-up / sign-in (`PendingInvitation::pull()`).
 */
final class PendingInvitation
{
    public const string SESSION_KEY = 'invitation_token';

    public static function put(?string $token): void
    {
        if (filled($token) && request()->hasSession()) {
            request()->session()->put(self::SESSION_KEY, $token);
        }
    }

    public static function token(): ?string
    {
        return request()->hasSession() ? request()->session()->get(self::SESSION_KEY) : null;
    }

    /**
     * Remove the token from the session and return the matching pending invitation (if still valid).
     */
    public static function pull(): ?Invitation
    {
        if (! request()->hasSession()) {
            return null;
        }

        $token = request()->session()->pull(self::SESSION_KEY);

        return is_string($token) ? Invitation::findPendingByToken($token) : null;
    }
}
