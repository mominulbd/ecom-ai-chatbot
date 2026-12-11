<?php

declare(strict_types=1);

use App\Enums\MemberRole;
use App\Models\User;
use App\Models\Workspace;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\Route;
use Laravel\Sanctum\Sanctum;

beforeEach(function (): void {
    $echo = fn () => response()->json(['workspace' => CurrentWorkspace::id(), 'role' => CurrentWorkspace::role()?->value]);
    Route::middleware(['web', 'auth', 'workspace'])->get('/_test/ws', $echo);
    Route::middleware(['api', 'auth:sanctum', 'workspace'])->get('/api/v1/_test/ws', $echo);
});

it('uses users.current_workspace_id on the web', function (): void {
    [$user, $ws] = $this->member(MemberRole::Agent);
    $other = Workspace::factory()->create();
    $other->addMember($user, MemberRole::Owner);

    $this->actingAs($user)->get('/_test/ws')->assertOk()->assertJson(['workspace' => $ws->id, 'role' => 'agent']);
});

it('falls back to a membership when current_workspace_id is stale', function (): void {
    [$user, $ws] = $this->member();
    $user->forceFill(['current_workspace_id' => Workspace::factory()->create()->id])->save();

    $this->actingAs($user)->get('/_test/ws')->assertJson(['workspace' => $ws->id]);
    expect($user->fresh()->current_workspace_id)->toBe($ws->id);
});

it('redirects web users without a workspace to onboarding', function (): void {
    $this->actingAs(User::factory()->create())->get('/_test/ws')->assertRedirect(route('onboarding'));
});

it('selects the API workspace from the X-Workspace-Id header', function (): void {
    [$user, $first] = $this->member();
    $second = Workspace::factory()->create();
    $second->addMember($user, MemberRole::Admin);
    Sanctum::actingAs($user);

    $this->getJson('/api/v1/_test/ws')->assertJson(['workspace' => $first->id, 'role' => 'owner']);
    $this->getJson('/api/v1/_test/ws', ['X-Workspace-Id' => $second->id])->assertJson(['workspace' => $second->id, 'role' => 'admin']);
});

it('rejects a workspace header the user is not a member of', function (string $header): void {
    [$user] = $this->member();
    Sanctum::actingAs($user);
    $value = $header === 'foreign' ? Workspace::factory()->create()->id : 'not-a-uuid';

    $this->getJson('/api/v1/_test/ws', ['X-Workspace-Id' => $value])
        ->assertForbidden()
        ->assertExactJson(['message' => 'You are not a member of this workspace.', 'code' => 'WORKSPACE_FORBIDDEN']);
})->with(['foreign', 'garbage']);

it('answers 409 NO_WORKSPACE on the API when the user has none', function (): void {
    Sanctum::actingAs(User::factory()->create());

    $this->getJson('/api/v1/_test/ws')->assertStatus(409)->assertJsonPath('code', 'NO_WORKSPACE');
});

it('blocks suspended workspaces', function (): void {
    [$user] = $this->member(workspace: Workspace::factory()->suspended()->create());
    Sanctum::actingAs($user);

    $this->getJson('/api/v1/_test/ws')->assertForbidden()->assertJsonPath('code', 'WORKSPACE_SUSPENDED');
});

it('switches the current workspace on the web', function (): void {
    [$user, $first] = $this->member();
    $second = Workspace::factory()->create();
    $second->addMember($user, MemberRole::Agent);

    $this->actingAs($user)->post(route('workspaces.switch', $second))->assertRedirect(route('dashboard'));
    expect($user->fresh()->current_workspace_id)->toBe($second->id);

    $this->actingAs($user)->from('/dashboard')->post(route('workspaces.switch', Workspace::factory()->create()))
        ->assertRedirect('/dashboard')
        ->assertSessionHas('toast', fn (array $t) => $t['code'] === 'WORKSPACE_FORBIDDEN');
    expect($user->fresh()->current_workspace_id)->toBe($second->id);
});

it('defines role gates', function (MemberRole $role, bool $manage, bool $owner): void {
    [$user, $ws] = $this->member($role);

    expect($user->can('manage-workspace', $ws))->toBe($manage)
        ->and($user->can('manage-team', $ws))->toBe($manage)
        ->and($user->can('owner-workspace', $ws))->toBe($owner)
        ->and($user->can('access-workspace', $ws))->toBeTrue()
        ->and($user->roleIn($ws))->toBe($role)
        ->and(User::factory()->create()->can('access-workspace', $ws))->toBeFalse();
})->with([
    'owner' => [MemberRole::Owner, true, true],
    'admin' => [MemberRole::Admin, true, false],
    'agent' => [MemberRole::Agent, false, false],
]);

it('guards admin routes with platform.admin', function (): void {
    Route::middleware(['web', 'auth', 'platform.admin'])->get('/_test/admin', fn () => response()->json(['bypassed' => CurrentWorkspace::isBypassed()]));

    [$user] = $this->member();
    $this->actingAs($user)->get('/_test/admin')->assertForbidden();

    $admin = User::factory()->platformAdmin()->create();
    $this->actingAs($admin)->get('/_test/admin')->assertOk()->assertJson(['bypassed' => true]);
});
