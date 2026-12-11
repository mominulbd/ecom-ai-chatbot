<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Auth;

use App\Actions\Auth\FindOrCreateGoogleUser;
use App\Exceptions\DomainException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\GoogleTokenRequest;
use App\Http\Resources\Core\AuthTokenResource;
use App\Services\Auth\GoogleIdTokenVerifier;
use Illuminate\Http\JsonResponse;

/**
 * @tags Auth
 */
class GoogleAuthController extends Controller
{
    /**
     * Sign in with Google (mobile).
     *
     * Verifies a Google ID token and returns a bearer token; creates the account on first sign-in.
     * Fails with 401 `INVALID_GOOGLE_TOKEN`.
     *
     * @unauthenticated
     */
    public function __invoke(GoogleTokenRequest $request, GoogleIdTokenVerifier $verifier, FindOrCreateGoogleUser $users): JsonResponse
    {
        $identity = $verifier->verify($request->validated('id_token'))
            ?? throw DomainException::make('INVALID_GOOGLE_TOKEN', __('Google sign-in failed. Please try again.'), 401);

        $user = $users->handle($identity);
        $user->forceFill(['last_login_at' => now()])->saveQuietly();

        return AuthTokenResource::make($user, $user->createToken($request->validated('device_name') ?: 'mobile')->plainTextToken)
            ->response()
            ->setStatusCode(200);
    }
}
