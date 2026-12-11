<?php

declare(strict_types=1);

namespace App\Actions\Auth;

use App\Models\User;
use App\Services\Auth\GoogleIdentity;
use Illuminate\Auth\Events\Registered;

/**
 * Sign in with Google: match by google_id, then by (verified-by-Google) email, else create the user.
 */
final class FindOrCreateGoogleUser
{
    public function handle(GoogleIdentity $google): User
    {
        $user = User::query()->where('google_id', $google->sub)->first()
            ?? User::query()->whereRaw('lower(email) = ?', [$google->email])->first();

        if ($user !== null) {
            $user->forceFill([
                'google_id' => $google->sub,
                'email_verified_at' => $user->email_verified_at ?? now(),
                'avatar_url' => $user->avatar_url ?? $google->avatarUrl,
            ])->save();

            return $user;
        }

        $user = new User([
            'name' => $google->name,
            'email' => $google->email,
            'avatar_url' => $google->avatarUrl,
            'locale' => app()->getLocale(),
        ]);
        $user->forceFill(['google_id' => $google->sub, 'email_verified_at' => now()])->save();

        event(new Registered($user));

        return $user;
    }
}
