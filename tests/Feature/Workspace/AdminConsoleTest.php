<?php

declare(strict_types=1);

use App\Enums\MemberRole;
use App\Enums\PlatformRole;
use App\Enums\WorkspaceStatus;
use App\Models\AuditLog;
use App\Models\Channel;
use App\Models\FeatureFlag;
use App\Models\FeatureFlagOverride;
use App\Models\ImpersonationSession;
use App\Models\PlatformAdmin;
use App\Models\User;
use App\Models\Workspace;
use App\Support\Features;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;

function admin_user(PlatformRole $role = PlatformRole::SuperAdmin): User
{
    $user = User::factory()->platformAdmin()->create();
    PlatformAdmin::query()->create(['user_id' => $user->id, 'role' => $role]);

    return $user;
}

function audit_rows(string $action): int
{
    return CurrentWorkspace::bypass(fn () => AuditLog::query()->where('action', $action)->count());
}

it('forbids the admin console to non-admins', function (): void {
    [$owner] = $this->actingAsMember();

    foreach (['/admin', '/admin/tenants', '/admin/impersonation', '/admin/channels', '/admin/webhooks',
        '/admin/delivery-failures', '/admin/ai-cost', '/admin/flags', '/admin/audit'] as $url) {
        $this->get($url)->assertForbidden();
    }

    $ws = Workspace::factory()->create();
    $this->post(route('admin.tenants.suspend', $ws), ['reason' => 'Spam reports'])->assertForbidden();
    $this->post(route('admin.impersonation.start', $ws), ['reason' => 'Looking around for fun'])->assertForbidden();
});

it('renders every admin console page for a platform admin', function (): void {
    $this->actingAs(admin_user());
    $ws = Workspace::factory()->create(['name' => 'Dhaka Jamdani House']);
    User::factory()->withWorkspace($ws)->create();

    $this->get(route('admin.overview'))->assertOk()->assertInertia(fn (Assert $p) => $p->component('admin/overview')
        ->has('kpis.tenants_total')->has('series', 30)->has('system')->has('counters.admin_channels'));

    $this->get(route('admin.tenants.index'))->assertOk()->assertInertia(fn (Assert $p) => $p->component('admin/tenants/index')
        ->where('tenants.meta.total', 1)->where('tenants.data.0.name', 'Dhaka Jamdani House')->has('counts'));

    foreach (['overview', 'members', 'channels', 'usage', 'audit'] as $tab) {
        $this->get(route('admin.tenants.show', ['workspace' => $ws, 'tab' => $tab]))->assertOk()
            ->assertInertia(fn (Assert $p) => $p->component('admin/tenants/show')->where('tab', $tab)
                ->where('tenant.plan', $ws->refresh()->plan)->has('members', 1));
    }

    $pages = [
        'admin.impersonation.index' => 'admin/impersonation/index',
        'admin.channels.index' => 'admin/channels/index',
        'admin.webhooks.index' => 'admin/webhooks/index',
        'admin.delivery.index' => 'admin/delivery-failures/index',
        'admin.ai-cost.index' => 'admin/ai-cost/index',
        'admin.flags.index' => 'admin/flags/index',
        'admin.audit.index' => 'admin/audit/index',
    ];

    foreach ($pages as $route => $component) {
        $this->get(route($route))->assertOk()->assertInertia(fn (Assert $p) => $p->component($component));
    }

    $this->get('/admin/tickets')->assertOk()->assertInertia(fn (Assert $p) => $p->component('admin/coming-soon'));
});

it('filters tenants by search and status', function (): void {
    $this->actingAs(admin_user());
    Workspace::factory()->create(['name' => 'Glow Skincare BD']);
    Workspace::factory()->suspended()->create(['name' => 'Gadget Bari BD']);

    $this->get(route('admin.tenants.index', ['q' => 'glow']))
        ->assertInertia(fn (Assert $p) => $p->where('tenants.meta.total', 1)->where('tenants.data.0.name', 'Glow Skincare BD'));
    $this->get(route('admin.tenants.index', ['status' => 'suspended']))
        ->assertInertia(fn (Assert $p) => $p->where('tenants.meta.total', 1)->where('tenants.data.0.name', 'Gadget Bari BD'));
});

it('suspends and unsuspends a workspace with an audited reason', function (): void {
    $this->actingAs(admin_user());
    $ws = Workspace::factory()->create();

    $this->post(route('admin.tenants.suspend', $ws), ['reason' => ''])->assertSessionHasErrors('reason');

    $this->post(route('admin.tenants.suspend', $ws), ['reason' => 'Chargeback fraud'])->assertRedirect();
    expect($ws->refresh()->status)->toBe(WorkspaceStatus::Suspended)
        ->and($ws->suspended_reason)->toBe('Chargeback fraud');

    $log = CurrentWorkspace::bypass(fn () => AuditLog::query()->where('action', 'admin.workspace_suspended')->sole());
    expect($log->workspace_id)->toBe($ws->id)->and($log->reason)->toBe('Chargeback fraud')
        ->and($log->actor_type->value)->toBe('platform_admin');

    $this->postJson(route('admin.tenants.suspend', $ws), ['reason' => 'Again please'])->assertStatus(409)->assertJsonPath('code', 'ALREADY_SUSPENDED');

    $this->post(route('admin.tenants.unsuspend', $ws), ['reason' => 'Resolved with owner'])->assertRedirect();
    expect($ws->refresh()->status)->toBe(WorkspaceStatus::Active)
        ->and(audit_rows('admin.workspace_unsuspended'))->toBe(1);
});

it('starts a read-only impersonation session, shares the banner, blocks writes and stops', function (): void {
    $admin = admin_user(PlatformRole::Support);
    $this->actingAs($admin);
    [, $ws] = $this->member(MemberRole::Owner);

    $this->post(route('admin.impersonation.start', $ws), ['reason' => 'short'])->assertSessionHasErrors('reason');
    $this->postJson(route('admin.impersonation.start', $ws), ['reason' => 'Owner says replies stopped', 'mode' => 'write', 'duration_min' => 15])
        ->assertForbidden()->assertJsonPath('code', 'IMPERSONATION_WRITE_FORBIDDEN');

    $this->post(route('admin.impersonation.start', $ws), [
        'reason' => 'Owner says replies stopped', 'ticket_ref' => '#4907', 'mode' => 'read_only', 'duration_min' => 15,
    ])->assertRedirect(route('dashboard'));

    $session = ImpersonationSession::query()->sole();
    expect($session->workspace_id)->toBe($ws->id)
        ->and($session->expires_at->diffInMinutes($session->started_at, true))->toEqual(15.0)
        ->and(audit_rows('admin.impersonation_started'))->toBe(1);

    $this->get(route('dashboard'))->assertOk()->assertInertia(fn (Assert $p) => $p
        ->where('impersonation.workspace_name', $ws->name)
        ->where('impersonation.ticket', '#4907')
        ->where('impersonation.mode', 'read_only')
        ->where('impersonation.stop_url', route('admin.impersonation.stop')));
    expect(audit_rows('impersonation.page_view'))->toBe(1);

    $this->patchJson(route('ai.settings.update'), [])->assertForbidden()->assertJsonPath('code', 'IMPERSONATION_READ_ONLY');

    $this->post(route('admin.impersonation.stop'))->assertRedirect(route('admin.tenants.show', $ws));
    expect($session->refresh()->ended_at)->not->toBeNull()
        ->and(audit_rows('admin.impersonation_ended'))->toBe(1);

    $this->get(route('admin.overview'))->assertInertia(fn (Assert $p) => $p->where('impersonation', null));
});

it('expires impersonation sessions past their window', function (): void {
    $admin = admin_user();
    $this->actingAs($admin);
    [, $ws] = $this->member(MemberRole::Owner);

    $this->post(route('admin.impersonation.start', $ws), ['reason' => 'Checking channel setup', 'duration_min' => 15]);
    $this->travel(16)->minutes();

    $this->get(route('admin.overview'))->assertInertia(fn (Assert $p) => $p->where('impersonation', null));
    expect(ImpersonationSession::query()->sole()->ended_at)->not->toBeNull();
});

it('lets a super admin start write sessions and end someone else\'s session', function (): void {
    [, $ws] = $this->member(MemberRole::Owner);
    $support = admin_user(PlatformRole::Support);
    $session = ImpersonationSession::query()->create([
        'admin_user_id' => $support->id, 'workspace_id' => $ws->id, 'mode' => 'read_only',
        'reason' => 'Checking channel setup', 'started_at' => now(), 'expires_at' => now()->addMinutes(30),
    ]);

    $this->actingAs(admin_user(PlatformRole::Engineer))->post(route('admin.impersonation.end', $session))->assertForbidden();
    $super = admin_user();
    $this->actingAs($super)->post(route('admin.impersonation.end', $session))->assertRedirect();
    expect($session->refresh()->ended_at)->not->toBeNull();

    $this->post(route('admin.impersonation.start', $ws), ['reason' => 'Fixing a broken playbook', 'mode' => 'write'])->assertRedirect(route('dashboard'));
    expect(ImpersonationSession::query()->where('admin_user_id', $super->id)->value('mode')->value)->toBe('write');
});

it('updates feature flags and per-tenant overrides and flushes the cache', function (): void {
    $this->actingAs(admin_user());
    $ws = Workspace::factory()->create();
    $flag = FeatureFlag::query()->create(['key' => 'inbox.bulk_reply', 'description' => 'Bulk reply', 'enabled' => true, 'rollout_percent' => 0]);

    expect(Features::enabled('inbox.bulk_reply', $ws))->toBeFalse();

    $this->patch(route('admin.flags.update', $flag), ['rollout_percent' => 100, 'reason' => 'GA'])->assertRedirect();
    expect($flag->refresh()->rollout_percent)->toBe(100)
        ->and(Features::enabled('inbox.bulk_reply', $ws))->toBeTrue()
        ->and(audit_rows('flag.updated'))->toBe(1);

    $this->put(route('admin.flags.override', $flag), ['workspace_id' => $ws->id, 'enabled' => false, 'reason' => 'Opted out'])->assertRedirect();
    expect(Features::enabled('inbox.bulk_reply', $ws))->toBeFalse()
        ->and(audit_rows('flag.override_set'))->toBe(1);

    $this->put(route('admin.flags.override', $flag), ['workspace_id' => $ws->id, 'enabled' => null])->assertRedirect();
    expect(FeatureFlagOverride::query()->count())->toBe(0)
        ->and(Features::enabled('inbox.bulk_reply', $ws))->toBeTrue();

    $this->post(route('admin.flags.store'), ['key' => 'Bad Key!'])->assertSessionHasErrors('key');
    $this->post(route('admin.flags.store'), ['key' => 'ai.kill_all', 'is_kill_switch' => true, 'enabled' => true])->assertRedirect();
    expect(FeatureFlag::query()->where('key', 'ai.kill_all')->value('is_kill_switch'))->toBeTrue();
});

it('replays and discards dead-lettered webhook events', function (): void {
    Queue::fake();
    $this->actingAs(admin_user());
    $ids = collect(range(1, 2))->map(function (int $i): string {
        $id = (string) Str::uuid7();
        DB::table('webhook_events')->insert([
            'id' => $id, 'provider' => 'meta_page', 'object' => 'page', 'dedupe_key' => "test:{$i}", 'body' => '{}',
            'status' => 'failed', 'attempts' => 5, 'signature_ok' => true, 'error' => 'boom', 'received_at' => now(),
        ]);

        return $id;
    });

    $this->post(route('admin.webhooks.batch'), ['ids' => [$ids[0]], 'action' => 'replay'])->assertRedirect();
    $this->post(route('admin.webhooks.batch'), ['ids' => [$ids[1]], 'action' => 'discard'])->assertRedirect();

    expect(DB::table('webhook_events')->where('id', $ids[0])->value('status'))->toBe('received')
        ->and(DB::table('webhook_events')->where('id', $ids[1])->value('status'))->toBe('ignored')
        ->and(audit_rows('admin.webhooks_replayed'))->toBe(1);

    $this->get(route('admin.webhooks.index'))->assertInertia(fn (Assert $p) => $p->where('totals.dlq', 0));
});

it('refuses to retry non-retryable delivery failures', function (): void {
    $this->actingAs(admin_user());

    $this->post(route('admin.delivery.retry'), ['channel_type' => 'whatsapp', 'error_code' => '131047'])
        ->assertSessionHas('toast');
    expect(audit_rows('admin.messages_retried'))->toBe(0);
});

it('filters the audit log and shows event detail', function (): void {
    $admin = admin_user();
    $this->actingAs($admin);
    $ws = Workspace::factory()->create();

    $this->post(route('admin.tenants.suspend', $ws), ['reason' => 'Chargeback fraud']);
    $this->post(route('admin.tenants.unsuspend', $ws), ['reason' => 'Resolved with owner']);

    $this->get(route('admin.audit.index', ['action' => 'admin.workspace_suspended']))
        ->assertInertia(fn (Assert $p) => $p->where('events.meta.total', 1)
            ->where('events.data.0.action', 'admin.workspace_suspended')
            ->where('selected.reason', 'Chargeback fraud'));

    $this->get(route('admin.audit.index', ['q' => 'unsuspended']))
        ->assertInertia(fn (Assert $p) => $p->where('events.meta.total', 1));

    $this->get(route('admin.audit.index', ['actor' => 'ai']))
        ->assertInertia(fn (Assert $p) => $p->where('events.meta.total', 0));
});

it('never exposes channel tokens in channel health', function (): void {
    $this->actingAs(admin_user());
    [, $ws] = $this->member(MemberRole::Owner);
    CurrentWorkspace::runAs($ws, fn () => Channel::factory()->create(['workspace_id' => $ws->id]));

    $response = $this->get(route('admin.channels.index', ['health' => 'all']))->assertOk();
    $props = json_encode($response->viewData('page')['props']);

    expect($props)->not->toContain('access_token')->not->toContain('token_encrypted');
});
