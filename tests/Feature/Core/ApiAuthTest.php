<?php

declare(strict_types=1);

use App\Models\Device;
use App\Models\User;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Notification;

it('registers a user and returns a token', function (): void {
    Notification::fake();

    $response = $this->postJson('/api/v1/auth/register', [
        'name' => 'Rina Akter',
        'email' => 'rina@example.com',
        'password' => 'password',
        'password_confirmation' => 'password',
        'locale' => 'en',
        'device_name' => 'Pixel 9',
    ]);

    $response->assertCreated()
        ->assertJsonStructure(['token', 'token_type', 'user' => ['id', 'name', 'email', 'locale', 'email_verified', 'workspaces']])
        ->assertJsonPath('user.email', 'rina@example.com')
        ->assertJsonPath('user.locale', 'en')
        ->assertJsonPath('user.workspaces', []);

    $user = User::query()->where('email', 'rina@example.com')->firstOrFail();
    expect($user->tokens()->first()->name)->toBe('Pixel 9');
});

it('validates registration with the error envelope', function (): void {
    $this->postJson('/api/v1/auth/register', ['email' => 'nope'])
        ->assertUnprocessable()
        ->assertJsonPath('code', 'VALIDATION_FAILED')
        ->assertJsonValidationErrors(['name', 'email', 'password']);
});

it('logs in and returns the user with workspaces and roles', function (): void {
    [$user, $ws] = $this->member();

    $this->postJson('/api/v1/auth/login', ['email' => $user->email, 'password' => 'password'])
        ->assertOk()
        ->assertJsonPath('token_type', 'Bearer')
        ->assertJsonPath('user.id', $user->id)
        ->assertJsonPath('user.workspaces.0.id', $ws->id)
        ->assertJsonPath('user.workspaces.0.role', 'owner');
});

it('rejects bad credentials', function (): void {
    $user = User::factory()->create();

    $this->postJson('/api/v1/auth/login', ['email' => $user->email, 'password' => 'wrong'])
        ->assertUnprocessable()
        ->assertJsonPath('code', 'INVALID_CREDENTIALS')
        ->assertJsonValidationErrors(['email']);
});

it('throttles login attempts', function (): void {
    foreach (range(1, 5) as $_) {
        $this->postJson('/api/v1/auth/login', ['email' => 'x@example.com', 'password' => 'wrong']);
    }

    $this->postJson('/api/v1/auth/login', ['email' => 'x@example.com', 'password' => 'wrong'])
        ->assertStatus(429)
        ->assertJsonPath('code', 'RATE_LIMITED');
});

it('returns me, updates me and logs out by revoking the token', function (): void {
    [$user] = $this->member();
    $token = $user->createToken('phone')->plainTextToken;
    $auth = ['Authorization' => "Bearer {$token}"];

    $this->getJson('/api/v1/auth/me', $auth)->assertOk()->assertJsonPath('data.email', $user->email);
    $this->patchJson('/api/v1/auth/me', ['locale' => 'en'], $auth)->assertOk()->assertJsonPath('data.locale', 'en');

    $this->postJson('/api/v1/auth/logout', [], $auth)->assertOk();
    expect($user->tokens()->count())->toBe(0);

    app('auth')->forgetGuards();
    $this->getJson('/api/v1/auth/me', $auth)->assertUnauthorized()->assertJsonPath('code', 'UNAUTHENTICATED');
});

it('sends a reset link without revealing whether the email exists', function (): void {
    Notification::fake();
    $user = User::factory()->create();

    $this->postJson('/api/v1/auth/forgot-password', ['email' => $user->email])->assertOk();
    $this->postJson('/api/v1/auth/forgot-password', ['email' => 'ghost@example.com'])->assertOk();

    Notification::assertSentTo($user, ResetPassword::class);
});

it('registers devices idempotently and only deletes own devices', function (): void {
    [$user] = $this->apiAsMember();

    $first = $this->postJson('/api/v1/devices', ['platform' => 'android', 'push_token' => 'fcm-token-1', 'app_version' => '1.0.0'])
        ->assertSuccessful()
        ->assertJsonMissingPath('data.push_token')
        ->json('data.id');

    $second = $this->postJson('/api/v1/devices', ['platform' => 'android', 'push_token' => 'fcm-token-1', 'app_version' => '1.0.1'])->json('data.id');

    expect($second)->toBe($first)
        ->and(Device::query()->count())->toBe(1)
        ->and(Device::query()->first()->push_token)->toBe('fcm-token-1');

    $foreign = User::factory()->create()->devices()->create(['platform' => 'ios', 'push_token' => 'apns', 'push_token_hash' => hash('sha256', 'apns')]);

    $this->deleteJson("/api/v1/devices/{$foreign->id}")->assertNotFound()->assertJsonPath('code', 'NOT_FOUND');
    $this->deleteJson("/api/v1/devices/{$first}")->assertNoContent();
    expect(Device::query()->count())->toBe(1);
});

it('signs in with a verified Google ID token', function (): void {
    config(['services.google.client_id' => 'web-client', 'services.google.allowed_client_ids' => ['ios-client']]);
    Http::fake([
        'oauth2.googleapis.com/*' => Http::response([
            'aud' => 'ios-client', 'iss' => 'https://accounts.google.com', 'exp' => (string) (time() + 600),
            'sub' => '1234567890', 'email' => 'Nadia@Example.com', 'email_verified' => 'true', 'name' => 'Nadia',
        ]),
    ]);

    $this->postJson('/api/v1/auth/google', ['id_token' => 'header.payload.sig'])
        ->assertOk()
        ->assertJsonPath('user.email', 'nadia@example.com')
        ->assertJsonPath('user.email_verified', true);

    expect(User::query()->where('google_id', '1234567890')->exists())->toBeTrue();
});

it('rejects a Google ID token for another audience', function (): void {
    config(['services.google.client_id' => 'web-client']);
    Http::fake(['oauth2.googleapis.com/*' => Http::response([
        'aud' => 'someone-else', 'iss' => 'accounts.google.com', 'exp' => (string) (time() + 600),
        'sub' => '1', 'email' => 'a@b.com', 'email_verified' => 'true',
    ])]);

    $this->postJson('/api/v1/auth/google', ['id_token' => 'x'])->assertUnauthorized()->assertJsonPath('code', 'INVALID_GOOGLE_TOKEN');
});
