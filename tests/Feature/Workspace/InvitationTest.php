<?php

declare(strict_types=1);

use App\Enums\InvitationStatus;
use App\Enums\MemberRole;
use App\Models\Invitation;
use App\Models\User;
use App\Models\Workspace;
use App\Notifications\InvitationAcceptedNotification;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\Notification;
use Inertia\Testing\AssertableInertia as Assert;
use Laravel\Sanctum\Sanctum;

/** @return array{0: Invitation, 1: string} */
function inviteWithToken(Workspace $ws, string $email, array $attrs = []): array
{
    $token = str_repeat('a', 20).bin2hex(random_bytes(8));

    $invite = CurrentWorkspace::runAs($ws, fn () => Invitation::query()->create([
        'email' => $email,
        'role' => MemberRole::Agent,
        'token' => hash('sha256', $token),
        'status' => InvitationStatus::Pending,
        'expires_at' => now()->addDays(7),
        ...$attrs,
    ]));

    return [$invite, $token];
}

it('shows the invitation to guests with sign-up links', function (): void {
    [, $ws] = $this->member();
    [, $token] = inviteWithToken($ws, 'guest@example.test');

    $this->get(route('invitations.show', $token))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page->component('workspace/invite')
            ->where('invitation.state', 'valid')
            ->where('invitation.account_exists', false)
            ->where('invitation.workspace.name', $ws->name));
});

it('renders an invalid token as a null invitation', function (): void {
    $this->get(route('invitations.show', str_repeat('z', 32)))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page->component('workspace/invite')->where('invitation', null));
});

it('accepts an invitation for the matching signed-in user', function (): void {
    Notification::fake();
    [$owner, $ws] = $this->member();
    $user = User::factory()->create(['email' => 'join@example.test']);
    [$invite, $token] = inviteWithToken($ws, 'join@example.test', ['inviter_id' => $owner->id]);

    $this->actingAs($user)->post(route('invitations.accept', $token))->assertRedirect(route('dashboard'));

    expect($ws->members()->whereKey($user->id)->exists())->toBeTrue()
        ->and($invite->fresh()->status)->toBe(InvitationStatus::Accepted)
        ->and($user->fresh()->current_workspace_id)->toBe($ws->id);
    Notification::assertSentTo($owner, InvitationAcceptedNotification::class);
});

it('rejects accepting with another account or after expiry', function (): void {
    [, $ws] = $this->member();
    $other = User::factory()->create();
    [, $token] = inviteWithToken($ws, 'someone@example.test');
    [, $expired] = inviteWithToken($ws, $other->email, ['expires_at' => now()->subDay()]);

    Sanctum::actingAs($other);
    $this->postJson(route('api.v1.workspace.invitations.accept', $token))->assertForbidden()->assertJsonPath('code', 'INVITATION_EMAIL_MISMATCH');
    $this->postJson(route('api.v1.workspace.invitations.accept', $expired))->assertStatus(410);
    expect($ws->members()->whereKey($other->id)->exists())->toBeFalse();
});

it('previews and accepts over the API without a workspace header', function (): void {
    [, $ws] = $this->member();
    $user = User::factory()->create(['email' => 'api@example.test']);
    [, $token] = inviteWithToken($ws, 'api@example.test');
    Sanctum::actingAs($user);

    $this->getJson(route('api.v1.workspace.invitations.preview', $token))->assertOk()->assertJsonPath('state', 'valid');
    $this->postJson(route('api.v1.workspace.invitations.accept', $token))->assertOk()->assertJsonPath('data.id', $ws->id);
});

it('declines an invitation', function (): void {
    [, $ws] = $this->member();
    $user = User::factory()->create(['email' => 'no@example.test']);
    [$invite, $token] = inviteWithToken($ws, 'no@example.test');

    $this->actingAs($user)->post(route('invitations.decline', $token))->assertRedirect();
    expect($invite->fresh()->status)->toBe(InvitationStatus::Rejected);
});

it('accepts a pending invitation automatically after registration with the invite token', function (): void {
    [, $ws] = $this->member();
    [, $token] = inviteWithToken($ws, 'fresh@example.test');

    $this->post(route('register.store'), [
        'name' => 'Fresh User',
        'email' => 'fresh@example.test',
        'password' => 'Password-123456!',
        'password_confirmation' => 'Password-123456!',
        'invite_token' => $token,
    ]);

    $user = User::query()->where('email', 'fresh@example.test')->first();
    expect($user)->not->toBeNull()
        ->and($ws->members()->whereKey($user->id)->exists())->toBeTrue();
});
