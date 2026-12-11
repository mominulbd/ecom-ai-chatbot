<?php

declare(strict_types=1);

use App\Enums\MemberRole;
use App\Models\Membership;
use App\Models\User;
use App\Models\Workspace;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Laravel\Sanctum\Sanctum;

it('shows the welcome step to users without a workspace', function (): void {
    $this->actingAs(User::factory()->create());

    $this->get(route('onboarding'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page->component('workspace/onboarding')->where('step', 1)->where('workspace', null)->has('districts', 64));
});

it('creates a workspace with logo and moves to the team step', function (): void {
    Storage::fake('public');
    $user = User::factory()->create();

    $this->actingAs($user)->post(route('onboarding.workspace.store'), [
        'name' => 'Rupa Fashion',
        'business_type' => 'fashion',
        'phone' => '01711234567',
        'district' => 'Dhaka',
        'logo' => UploadedFile::fake()->image('logo.png', 200, 200),
        'order_keywords' => ['অর্ডার', 'দাম'],
    ])->assertRedirect(route('onboarding', ['step' => 3]));

    $ws = Workspace::query()->where('name', 'Rupa Fashion')->firstOrFail();
    expect($ws->owner_id)->toBe($user->id)
        ->and($user->fresh()->current_workspace_id)->toBe($ws->id)
        ->and(Membership::query()->where('workspace_id', $ws->id)->where('user_id', $user->id)->value('role'))->toBe(MemberRole::Owner);
});

it('validates the workspace form', function (): void {
    $this->actingAs(User::factory()->create());

    $this->post(route('onboarding.workspace.store'), ['name' => '', 'business_type' => 'weapons', 'phone' => '123'])
        ->assertSessionHasErrors(['name', 'business_type', 'phone']);
    expect(Workspace::query()->count())->toBe(0);
});

it('completes onboarding and lands on the dashboard', function (): void {
    [, $ws] = $this->actingAsMember();
    $ws->forceFill(['onboarded_at' => null])->save();

    $this->get(route('onboarding'))->assertInertia(fn (Assert $page) => $page->where('step', 3));
    $this->post(route('workspace.onboarding.complete'))->assertRedirect(route('dashboard'));
    expect($ws->fresh()->onboarded_at)->not->toBeNull();
    $this->get(route('onboarding'))->assertRedirect(route('dashboard'));
});

it('lists, creates and switches workspaces over the API', function (): void {
    [$user, $ws] = $this->member();
    [, $other] = $this->member(MemberRole::Agent);
    $other->addMember($user, MemberRole::Agent);
    Sanctum::actingAs($user);

    $this->getJson(route('api.v1.workspace.workspaces.index'))->assertOk()->assertJsonCount(2, 'data');
    $this->postJson(route('api.v1.workspace.workspaces.switch', $other->id))->assertOk()->assertJsonPath('data.id', $other->id);
    expect($user->fresh()->current_workspace_id)->toBe($other->id);

    $this->postJson(route('api.v1.workspace.workspaces.store'), ['name' => 'API Shop', 'business_type' => 'fashion'])->assertCreated()->assertJsonPath('data.name', 'API Shop');
    $this->postJson(route('api.v1.workspace.workspaces.store'), ['name' => ''])->assertUnprocessable();
});

it('cannot switch into a workspace the user does not belong to', function (): void {
    [$user] = $this->member();
    $foreign = Workspace::factory()->create();
    Sanctum::actingAs($user);

    $this->postJson(route('api.v1.workspace.workspaces.switch', $foreign->id))->assertNotFound();
});
