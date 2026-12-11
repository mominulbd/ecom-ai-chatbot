<?php

declare(strict_types=1);

namespace App\Http\Controllers\Auth;

use App\Actions\Auth\FindOrCreateGoogleUser;
use App\Http\Controllers\Controller;
use App\Services\Auth\GoogleIdentity;
use App\Support\Tenancy\PendingInvitation;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Laravel\Socialite\Facades\Socialite;
use Symfony\Component\HttpFoundation\RedirectResponse as SymfonyRedirect;
use Throwable;

/**
 * "Continue with Google" on the web (Socialite). Needs GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET.
 */
class GoogleController extends Controller
{
    public function redirect(Request $request): SymfonyRedirect|RedirectResponse
    {
        if (blank(config('services.google.client_id'))) {
            return to_route('login')->with('toast', ['type' => 'error', 'message' => __('Google sign-in is not configured.')]);
        }

        PendingInvitation::put($request->query('invite'));

        return Socialite::driver('google')->redirect();
    }

    public function callback(Request $request, FindOrCreateGoogleUser $users): RedirectResponse
    {
        try {
            $google = Socialite::driver('google')->user();
        } catch (Throwable) {
            return to_route('login')->with('toast', ['type' => 'error', 'message' => __('Google sign-in failed. Please try again.')]);
        }

        $user = $users->handle(new GoogleIdentity(
            sub: (string) $google->getId(),
            email: strtolower((string) $google->getEmail()),
            name: (string) ($google->getName() ?: $google->getEmail()),
            avatarUrl: $google->getAvatar(),
        ));

        Auth::login($user, remember: true);
        $request->session()->regenerate();
        $user->forceFill(['last_login_at' => now()])->saveQuietly();

        return redirect()->intended(route('dashboard', absolute: false));
    }
}
