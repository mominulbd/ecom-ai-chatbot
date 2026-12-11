<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Auth;

use App\Actions\Fortify\CreateNewUser;
use App\Exceptions\DomainException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\ForgotPasswordRequest;
use App\Http\Requests\Auth\LoginRequest;
use App\Http\Requests\Auth\RegisterRequest;
use App\Http\Requests\Auth\UpdateMeRequest;
use App\Http\Resources\Core\AuthTokenResource;
use App\Http\Resources\Core\UserResource;
use App\Models\User;
use Illuminate\Auth\Events\Registered;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Laravel\Sanctum\PersonalAccessToken;

/**
 * Mobile authentication with Sanctum bearer tokens.
 *
 * @tags Auth
 */
class AuthController extends Controller
{
    /**
     * Register.
     *
     * Creates the account, sends the verification email and returns a bearer token. The user has no
     * workspace yet: workspace routes answer 409 `NO_WORKSPACE` until onboarding creates or joins one.
     *
     * @unauthenticated
     */
    public function register(RegisterRequest $request, CreateNewUser $creator): JsonResponse
    {
        // CreateNewUser re-validates (it needs password_confirmation, which validated() drops).
        $user = $creator->create($request->all());

        event(new Registered($user));

        return AuthTokenResource::make($user, $this->issueToken($user, $request->validated('device_name')))
            ->response()
            ->setStatusCode(201);
    }

    /**
     * Log in.
     *
     * Returns `{token, token_type, user}` where `user.workspaces` lists every workspace with the user's role.
     * Send the token as `Authorization: Bearer <token>` and pick a workspace with `X-Workspace-Id`.
     * Throttled to 5 attempts per minute per email + IP.
     *
     * @unauthenticated
     */
    public function login(LoginRequest $request): AuthTokenResource
    {
        $user = User::query()->whereRaw('lower(email) = ?', [strtolower($request->string('email')->value())])->first();

        if ($user === null || $user->password === null || ! Hash::check($request->string('password')->value(), $user->password)) {
            throw DomainException::make('INVALID_CREDENTIALS', __('auth.failed'), 422, ['email' => [__('auth.failed')]]);
        }

        $user->forceFill(['last_login_at' => now()])->saveQuietly();

        return AuthTokenResource::make($user, $this->issueToken($user, $request->validated('device_name')));
    }

    /**
     * Log out (revokes the current token).
     */
    public function logout(Request $request): JsonResponse
    {
        $token = $request->user()?->currentAccessToken();

        if ($token instanceof PersonalAccessToken) {
            $token->delete();
        }

        return response()->json(['message' => __('Logged out.')]);
    }

    /**
     * Current user.
     *
     * Includes `workspaces` with the user's role in each.
     */
    public function me(Request $request): UserResource
    {
        return UserResource::make($request->user()->load('workspaces'));
    }

    /**
     * Update the current user (name, locale).
     */
    public function updateMe(UpdateMeRequest $request): UserResource
    {
        $user = $request->user();
        $user->fill($request->validated())->save();

        return UserResource::make($user->load('workspaces'));
    }

    /**
     * Send a password reset link.
     *
     * Always answers 200 so it does not reveal whether the email exists.
     *
     * @unauthenticated
     */
    public function forgotPassword(ForgotPasswordRequest $request): JsonResponse
    {
        Password::sendResetLink(['email' => $request->validated('email')]);

        return response()->json(['message' => __('If that email is registered, a reset link is on its way.')]);
    }

    private function issueToken(User $user, ?string $deviceName): string
    {
        return $user->createToken($deviceName ?: 'mobile')->plainTextToken;
    }
}
