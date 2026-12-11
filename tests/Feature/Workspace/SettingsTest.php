<?php

declare(strict_types=1);

use App\Actions\Workspace\Settings\NotificationPreferences;
use App\Enums\MemberRole;
use App\Models\Membership;
use App\Models\User;
use App\Models\Workspace;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;

function settingsMembership(User $user, Workspace $ws): Membership
{
    return Membership::query()->where('workspace_id', $ws->id)->where('user_id', $user->id)->firstOrFail();
}

it('serves the settings home at GET /settings', function (): void {
    $this->actingAsMember();

    $this->get('/settings')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('workspace/settings/index')
            ->has('overview.completeness.percent')
            ->where('can.manage', true)
            ->where('can.delete', true));
});

it('renders every settings page', function (string $route, string $component): void {
    $this->actingAsMember();

    $this->get(route($route))->assertOk()->assertInertia(fn (Assert $page) => $page->component($component));
})->with([
    ['workspace.settings.business.edit', 'workspace/settings/business'],
    ['workspace.settings.workspace.edit', 'workspace/settings/workspace'],
    ['workspace.settings.region.edit', 'workspace/settings/region'],
    ['workspace.settings.notifications.edit', 'workspace/settings/notifications'],
    ['workspace.settings.usage', 'workspace/settings/usage'],
    ['workspace.settings.data.edit', 'workspace/settings/data-privacy'],
]);

it('lets agents view settings read-only', function (): void {
    $this->actingAsMember(MemberRole::Agent);

    $this->get(route('workspace.settings.business.edit'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page->where('can.manage', false)->where('can.delete', false));
});

it('updates the business profile, region and logo', function (): void {
    Storage::fake('public');
    config(['filesystems.default' => 'local']);
    [, $ws] = $this->actingAsMember(MemberRole::Admin);

    $this->from(route('workspace.settings.business.edit'))
        ->patch(route('workspace.settings.update'), [
            'name' => 'Rupkotha Fashion',
            'business_type' => 'fashion',
            'phone' => '01711223344',
            'profile' => ['district' => 'dhaka', 'address' => 'House 12, Road 5, Dhanmondi'],
            'logo' => UploadedFile::fake()->image('logo.png', 200, 200),
        ])
        ->assertRedirect(route('workspace.settings.business.edit'))
        ->assertSessionHasNoErrors();

    $ws->refresh();
    expect($ws->name)->toBe('Rupkotha Fashion')
        ->and($ws->phone)->toBe('+8801711223344')
        ->and($ws->settings['profile']['district'])->toBe('dhaka')
        ->and($ws->logo_url)->toContain('workspaces/'.$ws->id.'/logo/');
    expect(Storage::disk('public')->allFiles('workspaces/'.$ws->id.'/logo'))->toHaveCount(1);

    $this->patch(route('workspace.settings.update'), ['region' => ['time_format' => '24h', 'ai_reply_languages' => ['bn', 'en']]])
        ->assertSessionHasNoErrors();
    expect($ws->fresh()->settings['region']['time_format'])->toBe('24h')
        ->and($ws->fresh()->settings['profile']['district'])->toBe('dhaka');
});

it('validates settings input', function (): void {
    $this->actingAsMember();

    $this->patch(route('workspace.settings.update'), [
        'name' => '',
        'phone' => '12345',
        'profile' => ['district' => 'atlantis'],
        'region' => ['digits' => 'roman', 'ai_reply_languages' => []],
    ])->assertSessionHasErrors(['name', 'phone', 'profile.district', 'region.digits', 'region.ai_reply_languages']);
});

it('forbids agents from changing workspace settings', function (): void {
    [, $ws] = $this->actingAsMember(MemberRole::Agent);

    $this->patch(route('workspace.settings.update'), ['name' => 'Hijack'])->assertForbidden();
    expect($ws->fresh()->name)->not->toBe('Hijack');
});

it('stores notification preferences per member', function (): void {
    [$user, $ws] = $this->actingAsMember(MemberRole::Agent);

    $this->patch(route('workspace.settings.notifications.update'), [
        'events' => ['new_order' => ['email' => true, 'in_app' => false]],
        'quiet_hours' => ['enabled' => true, 'from' => '23:00', 'to' => '08:00', 'allow_critical' => true],
    ])->assertSessionHasNoErrors();

    $membership = settingsMembership($user, $ws);
    expect(NotificationPreferences::allows($membership, 'new_order', 'email'))->toBeTrue()
        ->and(NotificationPreferences::allows($membership, 'new_order', 'in_app'))->toBeFalse()
        ->and(NotificationPreferences::for($membership)['quiet_hours']['from'])->toBe('23:00');

    $this->patch(route('workspace.settings.notifications.update'), ['events' => ['made_up_event' => ['email' => true]]])
        ->assertSessionHasErrors('events');

    $this->patch(route('workspace.settings.notifications.update'), ['reset' => true])->assertSessionHasNoErrors();
    expect(NotificationPreferences::allows(settingsMembership($user, $ws), 'new_order', 'in_app'))->toBeTrue();
});

it('only lets the owner delete the workspace', function (): void {
    [, $ws] = $this->actingAsMember(MemberRole::Admin);

    $this->delete(route('workspace.settings.destroy'), ['confirm_name' => $ws->name])->assertForbidden();
    expect($ws->fresh()->trashed())->toBeFalse();
});

it('requires the exact workspace name to delete', function (): void {
    [, $ws] = $this->actingAsMember();

    $this->delete(route('workspace.settings.destroy'), ['confirm_name' => 'wrong name'])
        ->assertSessionHasErrors('confirm_name');
    expect(Workspace::query()->find($ws->id))->not->toBeNull();
});

it('soft deletes the workspace and moves the owner to another workspace', function (): void {
    [$owner, $ws] = $this->actingAsMember();
    $other = Workspace::factory()->create();
    $other->memberships()->create(['user_id' => $owner->id, 'role' => MemberRole::Agent]);

    $this->delete(route('workspace.settings.destroy'), ['confirm_name' => $ws->name, 'confirm_exported' => true])
        ->assertRedirect(route('dashboard'));

    expect(Workspace::withTrashed()->find($ws->id)->trashed())->toBeTrue()
        ->and($owner->fresh()->current_workspace_id)->toBe($other->id);
    $this->assertDatabaseHas('audit_logs', ['action' => 'workspace.deleted']);
});

it('sends the owner to onboarding after deleting their only workspace', function (): void {
    [$owner, $ws] = $this->actingAsMember();

    $this->delete(route('workspace.settings.destroy'), ['confirm_name' => $ws->name])->assertRedirect(route('onboarding'));
    expect($owner->fresh()->current_workspace_id)->toBeNull();
});

it('shows usage for a period', function (): void {
    $this->actingAsMember();

    $this->get(route('workspace.settings.usage', ['period' => '7d']))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page->where('period', '7d')->has('usage.ai_replies')->has('usage.by_provider'));
});

// API

it('reads and patches settings over the API', function (): void {
    [, $ws] = $this->apiAsMember();

    $this->getJson(route('api.v1.workspace.settings.show'))
        ->assertOk()
        ->assertJsonPath('data.id', $ws->id)
        ->assertJsonStructure(['data' => ['name', 'region', 'profile']]);

    $this->patchJson(route('api.v1.workspace.settings.update'), ['timezone' => 'Asia/Dhaka', 'region' => ['digits' => 'latin']])
        ->assertOk()
        ->assertJsonPath('data.region.digits', 'latin');

    $this->patchJson(route('api.v1.workspace.settings.update'), ['slug' => 'Not A Slug!'])
        ->assertUnprocessable()
        ->assertJsonValidationErrors('slug');
});

it('returns 403 to agents patching settings over the API', function (): void {
    $this->apiAsMember(MemberRole::Agent);

    $this->getJson(route('api.v1.workspace.settings.show'))->assertOk();
    $this->patchJson(route('api.v1.workspace.settings.update'), ['name' => 'Nope'])->assertForbidden();
    $this->deleteJson(route('api.v1.workspace.settings.destroy'), ['confirm_name' => 'x'])->assertForbidden();
});

it('handles notification preferences and usage over the API', function (): void {
    $this->apiAsMember(MemberRole::Agent);

    $this->getJson(route('api.v1.workspace.settings.notifications.show'))
        ->assertOk()
        ->assertJsonStructure(['data' => ['events', 'quiet_hours', 'groups']]);

    $this->patchJson(route('api.v1.workspace.settings.notifications.update'), ['events' => ['handoff' => ['push' => false]]])
        ->assertOk()
        ->assertJsonPath('data.events.handoff.push', false);

    $this->getJson(route('api.v1.workspace.settings.usage', ['period' => '90d']))
        ->assertOk()
        ->assertJsonPath('data.period', '90d');
});

it('deletes the workspace over the API', function (): void {
    [, $ws] = $this->apiAsMember();

    $this->deleteJson(route('api.v1.workspace.settings.destroy'), ['confirm_name' => 'nope'])->assertUnprocessable();
    $this->deleteJson(route('api.v1.workspace.settings.destroy'), ['confirm_name' => $ws->name])
        ->assertOk()
        ->assertJsonPath('data', null);
    expect(Workspace::withTrashed()->find($ws->id)->trashed())->toBeTrue();
});

it('keeps settings isolated between workspaces', function (): void {
    [, $mine] = $this->apiAsMember();
    $theirs = Workspace::factory()->create(['name' => 'Theirs']);

    $this->patchJson(route('api.v1.workspace.settings.update'), ['name' => 'Mine updated'])->assertOk();

    expect($theirs->fresh()->name)->toBe('Theirs')->and($mine->fresh()->name)->toBe('Mine updated');

    $this->withHeader('X-Workspace-Id', $theirs->id)->getJson(route('api.v1.workspace.settings.show'))->assertForbidden();
});
