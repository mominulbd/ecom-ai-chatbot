<?php

declare(strict_types=1);

use App\Enums\MemberRole;
use App\Models\FeatureFlag;
use App\Models\User;
use App\Models\Workspace;
use Inertia\Testing\AssertableInertia as Assert;

it('shares auth, workspace, workspaces, locale, features and reverb props', function (): void {
    [$user, $ws] = $this->actingAsMember(MemberRole::Admin);
    Workspace::factory()->create(['name' => 'Zeta Shop'])->addMember($user, MemberRole::Agent);
    FeatureFlag::query()->create(['key' => 'ai.voice_notes', 'enabled' => true]);

    $this->get(route('dashboard'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->where('auth.user.id', $user->id)
            ->where('auth.user.locale', 'bn')
            ->where('workspace.id', $ws->id)
            ->where('workspace.role', 'admin')
            ->has('workspaces', 2)
            ->where('locale', 'bn')
            ->where('features', ['ai.voice_notes' => true])
            ->has('reverb.key')
            ->where('flash.toast', null));
});

it('switches the locale for guests and users', function (): void {
    $this->post(route('locale.update'), ['locale' => 'en'])->assertRedirect();
    expect(session('locale'))->toBe('en');

    [$user] = $this->actingAsMember();
    $this->post(route('locale.update'), ['locale' => 'en']);
    expect($user->fresh()->locale->value)->toBe('en');

    $this->get(route('dashboard'))->assertInertia(fn (Assert $page) => $page->where('locale', 'en'));
});

it('normalizes string toasts', function (): void {
    $this->actingAsMember();

    $this->withSession(['toast' => 'Saved'])->get(route('dashboard'))
        ->assertInertia(fn (Assert $page) => $page->where('flash.toast', ['type' => 'success', 'message' => 'Saved']));
});

it('stores an invitation token from the register page', function (): void {
    $this->get('/register?invite=abc123')->assertOk();

    expect(session('invitation_token'))->toBe('abc123');
});

it('seeds the demo data', function (): void {
    $this->seed();

    $owner = User::query()->where('email', 'owner@demo.test')->sole();
    expect($owner->roleIn($owner->current_workspace_id))->toBe(MemberRole::Owner)
        ->and(User::query()->where('email', 'agent@demo.test')->sole()->roleIn($owner->current_workspace_id))->toBe(MemberRole::Agent)
        ->and(User::query()->where('email', 'admin@ecomaichat.test')->sole()->is_platform_admin)->toBeTrue();
});
