<?php

declare(strict_types=1);

use App\Enums\Billing\SubscriptionStatus;
use App\Enums\Channels\WaitlistPriority;
use App\Enums\Channels\WaitlistStatus;
use App\Enums\MemberRole;
use App\Enums\PlatformRole;
use App\Models\AuditLog;
use App\Models\Channel;
use App\Models\PlatformAdmin;
use App\Models\Subscription;
use App\Models\User;
use App\Models\WhatsappOnboarding;
use App\Models\WhatsappWaitlistEntry;
use App\Models\Workspace;
use App\Notifications\WhatsappSlots\WhatsappSlotReserved;
use App\Notifications\WhatsappSlots\WhatsappWaitlistUpdate;
use App\Services\Channels\WhatsAppSlots;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Notification;
use Inertia\Testing\AssertableInertia as Assert;

beforeEach(function (): void {
    config(['services.whatsapp.onboarding_cap' => 3]);
});

function wa_admin(): User
{
    $user = User::factory()->platformAdmin()->create();
    PlatformAdmin::query()->create(['user_id' => $user->id, 'role' => PlatformRole::SuperAdmin]);

    return $user;
}

function wa_onboard(Workspace $ws, int $daysAgo = 0, int $hoursAgo = 0): WhatsappOnboarding
{
    return CurrentWorkspace::bypass(fn () => WhatsappOnboarding::query()->create([
        'workspace_id' => $ws->id, 'phone_number_id' => (string) random_int(100000, 999999),
        'completed_at' => now()->subDays($daysAgo)->subHours($hoursAgo),
    ]));
}

function wa_entry(Workspace $ws, array $attrs = []): WhatsappWaitlistEntry
{
    $entry = app(WhatsAppSlots::class)->join($ws, null);
    $entry->forceFill($attrs)->save();

    return $entry;
}

function wa_sub(Workspace $ws, string $plan, SubscriptionStatus $status): void
{
    CurrentWorkspace::bypass(fn () => Subscription::query()->withoutGlobalScopes()->updateOrCreate(['workspace_id' => $ws->id], [
        'plan_key' => $plan, 'status' => $status, 'current_period_start' => now(), 'current_period_end' => now()->addDays(30),
    ]));
}

it('counts Embedded Signups in the rolling 7 days and derives free slots and the next free time', function (): void {
    $slots = app(WhatsAppSlots::class);
    $a = Workspace::factory()->create();
    $old = wa_onboard($a, daysAgo: 8);
    $first = wa_onboard($a, daysAgo: 6, hoursAgo: 2);
    wa_onboard($a, daysAgo: 1);

    expect($slots->cap())->toBe(3)
        ->and($slots->used())->toBe(2)
        ->and($slots->free())->toBe(1)
        ->and($slots->nextFreeAt())->toBeNull();

    wa_onboard($a);
    expect($slots->used())->toBe(3)->and($slots->free())->toBe(0)
        ->and($slots->nextFreeAt()?->toIso8601String())->toBe($first->completed_at->addDays(7)->toIso8601String());

    $series = $slots->dailySeries();
    expect($series)->toHaveCount(7)->and(array_sum(array_column($series, 'count')))->toBe(3);
    expect($old->exists)->toBeTrue();
});

it('counts active reservations against the cap and expires old ones back to waiting', function (): void {
    $slots = app(WhatsAppSlots::class);
    $ws = Workspace::factory()->create();
    wa_onboard($ws);
    $held = wa_entry(Workspace::factory()->create(), ['status' => WaitlistStatus::Reserved, 'reserved_until' => now()->addDay()]);
    $stale = wa_entry(Workspace::factory()->create(), ['status' => WaitlistStatus::Reserved, 'reserved_until' => now()->subMinute()]);

    expect($slots->free())->toBe(1);
    expect($stale->fresh()->status)->toBe(WaitlistStatus::Waiting)
        ->and($held->fresh()->status)->toBe(WaitlistStatus::Reserved);
});

it('uses the platform setting cap override via config default', function (): void {
    config(['services.whatsapp.onboarding_cap' => 200]);
    expect(app(WhatsAppSlots::class)->cap())->toBe(200);
});

it('orders the waitlist paid > pilot > trial, then by request time, with overrides', function (): void {
    $slots = app(WhatsAppSlots::class);
    $trial = Workspace::factory()->create(['plan' => 'growth']);
    wa_sub($trial, 'growth', SubscriptionStatus::Trialing);
    $pilot = Workspace::factory()->create(['settings' => ['pilot' => true]]);
    $paid = Workspace::factory()->create(['plan' => 'starter']);
    wa_sub($paid, 'starter', SubscriptionStatus::Active);
    $paid2 = Workspace::factory()->create(['plan' => 'starter']);
    wa_sub($paid2, 'starter', SubscriptionStatus::Active);

    $t = $slots->join($trial, null);
    $this->travel(1)->seconds();
    $p = $slots->join($pilot, null);
    $this->travel(1)->seconds();
    $x = $slots->join($paid, null);
    $this->travel(1)->seconds();
    $y = $slots->join($paid2, null);

    expect($t->priority)->toBe(WaitlistPriority::Trial)->and($p->priority)->toBe(WaitlistPriority::Pilot)->and($x->priority)->toBe(WaitlistPriority::Paid);
    expect($slots->queue()->pluck('id')->all())->toBe([$x->id, $y->id, $p->id, $t->id]);

    // Joining again is idempotent.
    expect($slots->join($trial, null)->id)->toBe($t->id);

    $t->forceFill(['priority_override' => WaitlistPriority::Paid])->save();
    expect($slots->queue()->pluck('id')->all())->toBe([$t->id, $x->id, $y->id, $p->id]); // earlier request wins inside the paid group
});

it('gates the tenant: blocked without a free slot, allowed with a reservation', function (): void {
    [$owner, $ws] = $this->actingAsMember();
    $other = Workspace::factory()->create();
    foreach (range(1, 3) as $i) {
        wa_onboard($other, hoursAgo: $i);
    }

    $this->getJson(route('channels.whatsapp.slot'))->assertOk()
        ->assertJsonPath('data.can_start', false)->assertJsonPath('data.free', 0)->assertJsonPath('data.entry', null)
        ->assertJsonPath('data.priority', 'trial');

    $this->postJson(route('channels.whatsapp.waitlist.join'))->assertOk()
        ->assertJsonPath('data.entry.status', 'waiting')->assertJsonPath('data.entry.position', 1)
        ->assertJsonPath('data.waiting_total', 1)->assertJsonStructure(['data' => ['estimated_at', 'reserve_hours']]);

    $entry = CurrentWorkspace::bypass(fn () => WhatsappWaitlistEntry::query()->where('workspace_id', $ws->id)->firstOrFail());
    $entry->forceFill(['status' => WaitlistStatus::Reserved, 'reserved_until' => now()->addHours(48)])->save();

    $this->getJson(route('channels.whatsapp.slot'))->assertOk()
        ->assertJsonPath('data.can_start', true)->assertJsonPath('data.entry.status', 'reserved');

    $this->postJson(route('channels.whatsapp.waitlist.leave'))->assertOk()->assertJsonPath('data.entry', null);
    expect($entry->fresh()->status)->toBe(WaitlistStatus::Cancelled);
});

it('forbids agents from joining the waitlist', function (): void {
    $this->actingAsMember(MemberRole::Agent);
    $this->postJson(route('channels.whatsapp.waitlist.join'))->assertForbidden();
});

it('exposes the slot status on the mobile API', function (): void {
    $this->apiAsMember();
    $this->getJson('/api/v1/channels/whatsapp/slot')->assertOk()->assertJsonPath('data.can_start', true)->assertJsonPath('data.cap', 3);
});

it('refuses Embedded Signup when the cap is reached and records it when a slot is free', function (): void {
    Http::preventStrayRequests();
    Http::allowStrayRequests(['http://[::1]:5173/*', 'http://127.0.0.1:5173/*', 'http://localhost:5173/*']);
    config([
        'services.meta.app_id' => '111', 'services.meta.app_secret' => 'secret', 'services.meta.flb_config_id' => 'CFG1',
        'services.meta.wa_es_config_id' => 'CFG2', 'services.meta.graph_version' => 'v23.0',
    ]);
    [$owner, $ws] = $this->apiAsMember();
    $other = Workspace::factory()->create();
    $onboardings = collect(range(1, 3))->map(fn ($i) => wa_onboard($other, hoursAgo: $i));

    $payload = ['code' => 'CODE', 'waba_id' => '1029384756', 'phone_number_id' => '5647382910', 'coexistence' => true];
    $this->postJson('/api/v1/channels/whatsapp/embedded-signup', $payload)
        ->assertStatus(409)->assertJsonPath('code', 'WHATSAPP_WAITLISTED');
    Http::assertNothingSent();

    $onboardings->first()->forceFill(['completed_at' => now()->subDays(8)])->save();
    $entry = wa_entry($ws);
    Http::fake(['graph.facebook.com/*' => Http::response([
        'access_token' => 'TOKEN', 'id' => 'X', 'name' => 'Rakib Fashion', 'display_phone_number' => '+880 1711-000000',
        'verified_name' => 'Rakib Fashion', 'quality_rating' => 'GREEN', 'success' => true, 'request_id' => 'R1',
        'data' => ['is_valid' => true, 'scopes' => ['whatsapp_business_messaging'], 'expires_at' => 0],
    ])]);

    $this->postJson('/api/v1/channels/whatsapp/embedded-signup', $payload)->assertSuccessful();

    $rows = CurrentWorkspace::bypass(fn () => WhatsappOnboarding::query()->where('workspace_id', $ws->id)->get());
    expect($rows)->toHaveCount(1)->and($rows->first()->phone_number_id)->toBe('5647382910')
        ->and($entry->fresh()->status)->toBe(WaitlistStatus::Onboarded);

    // Reconnecting the same live number is not counted again.
    $this->postJson('/api/v1/channels/whatsapp/embedded-signup', $payload)->assertSuccessful();
    expect(CurrentWorkspace::bypass(fn () => WhatsappOnboarding::query()->where('workspace_id', $ws->id)->count()))->toBe(1);
    expect(CurrentWorkspace::bypass(fn () => Channel::query()->where('external_id', '5647382910')->count()))->toBe(1);
});

it('forbids the admin WhatsApp slots page and actions to non-admins', function (): void {
    $this->actingAsMember();
    $ws = Workspace::factory()->create();
    $entry = wa_entry($ws);

    $this->get('/admin/whatsapp')->assertForbidden();
    $this->post(route('admin.whatsapp.reserve'), ['workspace_id' => $ws->id])->assertForbidden();
    $this->post(route('admin.whatsapp.entries.cancel', $entry), ['reason' => 'Spam signup'])->assertForbidden();
    $this->post(route('admin.whatsapp.notify'))->assertForbidden();
});

it('renders the admin page with usage, tier and the ordered waitlist', function (): void {
    $admin = wa_admin();
    $a = Workspace::factory()->create(['name' => 'Gadget Bari BD']);
    wa_onboard($a, daysAgo: 2);
    $paid = Workspace::factory()->create(['name' => 'Rakib Fashion House', 'plan' => 'starter']);
    wa_sub($paid, 'starter', SubscriptionStatus::Active);
    $pilot = Workspace::factory()->create(['name' => 'Baby Care Bazar', 'settings' => ['pilot' => true]]);
    wa_entry($pilot);
    $this->travel(1)->seconds();
    wa_entry($paid);

    $this->actingAs($admin)->get(route('admin.whatsapp.index'))->assertOk()
        ->assertInertia(fn (Assert $p) => $p->component('admin/whatsapp/index')
            ->where('usage.cap', 3)->where('usage.used', 1)->where('usage.free', 2)->has('usage.series', 7)
            ->where('usage.frees.0.workspace_name', 'Gadget Bari BD')
            ->where('tier.next', 200)
            ->where('waitlist.total', 2)
            ->where('waitlist.entries.0.name', 'Rakib Fashion House')->where('waitlist.entries.0.priority', 'paid')
            ->where('waitlist.entries.1.name', 'Baby Care Bazar')->where('waitlist.entries.1.priority', 'pilot')
            ->has('counters.admin_channels'));
});

it('lets an admin reserve, release, reorder, re-prioritise and cancel, all audited', function (): void {
    Notification::fake();
    $admin = wa_admin();
    $ws = Workspace::factory()->create(['name' => 'Chittagong Organic Foods']);
    $owner = User::factory()->withWorkspace($ws)->create();
    $b = Workspace::factory()->create();
    $c = Workspace::factory()->create();
    $eb = wa_entry($b);
    $this->travel(1)->seconds();
    $ec = wa_entry($c);
    $this->actingAs($admin);

    // Reserve from the header (tenant not queued yet): creates the entry, notifies owner (in-app + mail).
    $this->post(route('admin.whatsapp.reserve'), ['workspace_id' => $ws->id, 'hours' => 48, 'note' => 'Pilot onboarding call'])
        ->assertRedirect()->assertSessionHas('toast');
    $entry = CurrentWorkspace::bypass(fn () => WhatsappWaitlistEntry::query()->where('workspace_id', $ws->id)->firstOrFail());
    expect($entry->status)->toBe(WaitlistStatus::Reserved)
        ->and($entry->reserved_until->diffInHours(now(), true))->toBeGreaterThan(47.9);
    Notification::assertSentTo($owner, WhatsappSlotReserved::class, fn ($n, $channels) => in_array('mail', $channels, true));
    expect(app(WhatsAppSlots::class)->free())->toBe(2);

    // Release needs a reason.
    $this->post(route('admin.whatsapp.entries.release', $entry), ['reason' => ''])->assertSessionHasErrors('reason');
    $this->post(route('admin.whatsapp.entries.release', $entry), ['reason' => 'Merchant not ready'])->assertRedirect();
    expect($entry->fresh()->status)->toBe(WaitlistStatus::Waiting);

    // Reorder within the same priority (all pilot).
    $this->post(route('admin.whatsapp.entries.move', $ec), ['direction' => 'up', 'reason' => 'Promised at kickoff'])->assertRedirect();
    expect(app(WhatsAppSlots::class)->queue()->pluck('id')->take(2)->all())->toBe([$ec->id, $eb->id]);

    // Priority override.
    $this->post(route('admin.whatsapp.entries.priority', $entry), ['priority' => 'paid', 'reason' => 'Paid by bank transfer'])->assertRedirect();
    expect(app(WhatsAppSlots::class)->queue()->first()->id)->toBe($entry->id);

    // Cannot move across priority groups.
    $this->post(route('admin.whatsapp.entries.move', $ec), ['direction' => 'up', 'reason' => 'Try to jump'])
        ->assertSessionHas('toast', fn ($t) => ($t['code'] ?? null) === 'CANNOT_MOVE');

    // Notify all waiting merchants.
    $this->post(route('admin.whatsapp.notify'))->assertRedirect();
    Notification::assertSentTo($owner, WhatsappWaitlistUpdate::class);

    // Cancel.
    $this->post(route('admin.whatsapp.entries.cancel', $eb), ['reason' => 'Duplicate signup'])->assertRedirect();
    expect($eb->fresh()->status)->toBe(WaitlistStatus::Cancelled);

    $actions = CurrentWorkspace::bypass(fn () => AuditLog::query()->where('action', 'like', 'admin.whatsapp_%')->pluck('action')->all());
    expect($actions)->toContain('admin.whatsapp_slot_reserved', 'admin.whatsapp_slot_released', 'admin.whatsapp_waitlist_moved',
        'admin.whatsapp_waitlist_priority', 'admin.whatsapp_waitlist_notified', 'admin.whatsapp_waitlist_cancelled');
});

it('refuses a reservation when no slot is free or the tenant is suspended', function (): void {
    $admin = wa_admin();
    $other = Workspace::factory()->create();
    foreach (range(1, 3) as $i) {
        wa_onboard($other, hoursAgo: $i);
    }
    $ws = Workspace::factory()->create();
    $suspended = Workspace::factory()->suspended()->create();
    $this->actingAs($admin);

    $this->post(route('admin.whatsapp.reserve'), ['workspace_id' => $ws->id])
        ->assertSessionHas('toast', fn ($t) => ($t['code'] ?? null) === 'NO_FREE_SLOT');
    $this->post(route('admin.whatsapp.reserve'), ['workspace_id' => $suspended->id])
        ->assertSessionHas('toast', fn ($t) => ($t['code'] ?? null) === 'WORKSPACE_SUSPENDED');
    expect(CurrentWorkspace::bypass(fn () => WhatsappWaitlistEntry::query()->where('status', 'reserved')->count()))->toBe(0);
});
