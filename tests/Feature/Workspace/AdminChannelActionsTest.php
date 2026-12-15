<?php

declare(strict_types=1);

use App\Enums\ChannelStatus;
use App\Enums\ChannelType;
use App\Enums\MemberRole;
use App\Enums\PlatformRole;
use App\Models\AuditLog;
use App\Models\Channel;
use App\Models\PlatformAdmin;
use App\Models\User;
use App\Models\Workspace;
use App\Notifications\Admin\ChannelAttentionNotification;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Http\Client\Request as HttpRequest;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Notification;
use Inertia\Testing\AssertableInertia as Assert;

beforeEach(function (): void {
    Http::preventStrayRequests();
    Http::allowStrayRequests(['http://[::1]:5173/*', 'http://127.0.0.1:5173/*', 'http://localhost:5173/*']);
    config([
        'services.meta.app_id' => '111',
        'services.meta.app_secret' => 'secret-current',
        'services.meta.instagram_app_id' => '222',
        'services.meta.instagram_app_secret' => 'ig-secret',
        'services.meta.graph_version' => 'v23.0',
    ]);
});

function chanact_admin(): User
{
    $user = User::factory()->platformAdmin()->create();
    PlatformAdmin::query()->create(['user_id' => $user->id, 'role' => PlatformRole::SuperAdmin]);

    return $user;
}

/**
 * @param  array<string, mixed>  $attrs
 * @return array{0: Workspace, 1: Channel}
 */
function chanact_channel(array $attrs = [], ?Workspace $ws = null): array
{
    $ws ??= Workspace::factory()->create(['name' => 'Gadget Bari BD']);
    $channel = CurrentWorkspace::runAs($ws, fn () => Channel::factory()->create($attrs + ['external_id' => 'PAGE1', 'name' => 'Gadget Bari BD']));

    return [$ws, $channel];
}

function chanact_audits(string $action): int
{
    return CurrentWorkspace::bypass(fn () => AuditLog::query()->where('action', $action)->count());
}

function chanact_fresh(Channel $channel): Channel
{
    return CurrentWorkspace::bypass(fn () => Channel::query()->findOrFail($channel->id));
}

it('forbids the channel actions to non-admins', function (): void {
    [, $channel] = chanact_channel();
    [$owner] = $this->actingAsMember();

    $this->post(route('admin.channels.recheck', $channel))->assertForbidden();
    $this->post(route('admin.channels.resubscribe', $channel), ['reason' => 'Webhook missing'])->assertForbidden();
    $this->post(route('admin.channels.notify', $channel), ['reason' => 'Token expired'])->assertForbidden();
    $this->post(route('admin.channels.bulk'), ['action' => 'recheck', 'ids' => [$channel->id]])->assertForbidden();

    Http::assertNothingSent();
});

it('re-checks a channel now and stores the fresh health', function (): void {
    [, $channel] = chanact_channel(['webhook_subscribed' => false, 'status' => ChannelStatus::Error]);
    Http::fake([
        'graph.facebook.com/*/debug_token*' => Http::response(['data' => ['is_valid' => true, 'scopes' => ['pages_messaging', 'pages_manage_metadata', 'pages_show_list'], 'expires_at' => 0]]),
        'graph.facebook.com/*/PAGE1/subscribed_apps*' => Http::sequence()
            ->push(['data' => []])
            ->push(['success' => true]),
    ]);
    $this->actingAs(chanact_admin());

    $this->post(route('admin.channels.recheck', $channel))->assertRedirect()->assertSessionHas('toast');

    $fresh = chanact_fresh($channel);
    expect($fresh->status)->toBe(ChannelStatus::Active)
        ->and($fresh->webhook_subscribed)->toBeTrue()
        ->and($fresh->health['checked_at'])->not->toBeNull()
        ->and(chanact_audits('admin.channel_rechecked'))->toBe(1);
});

it('force-resubscribes a Messenger Page with the Page fields and audits the reason', function (): void {
    [, $channel] = chanact_channel(['webhook_subscribed' => false]);
    Http::fake(['graph.facebook.com/*' => Http::response(['success' => true])]);
    $this->actingAs(chanact_admin());

    $this->post(route('admin.channels.resubscribe', $channel), ['reason' => 'Ticket #4907 webhook missing'])
        ->assertRedirect()->assertSessionHas('toast', fn ($t) => str_contains((string) $t, 'Webhooks re-subscribed'));

    Http::assertSent(fn (HttpRequest $r) => $r->method() === 'POST'
        && str_contains($r->url(), '/PAGE1/subscribed_apps')
        && str_contains(urldecode($r->url()), 'subscribed_fields=messages,messaging_postbacks'));
    expect(chanact_fresh($channel)->webhook_subscribed)->toBeTrue();

    $log = CurrentWorkspace::bypass(fn () => AuditLog::query()->where('action', 'admin.channel_resubscribed')->sole());
    expect($log->reason)->toBe('Ticket #4907 webhook missing')
        ->and($log->workspace_id)->toBe($channel->workspace_id)
        ->and($log->diff['result'])->toBe('subscribed');
});

it('resubscribes WhatsApp on the WABA and Instagram on graph.instagram.com', function (): void {
    [$ws, $wa] = chanact_channel(['type' => ChannelType::Whatsapp, 'external_id' => 'PNID1', 'external_parent_id' => 'WABA1']);
    [, $ig] = chanact_channel(['type' => ChannelType::Instagram, 'external_id' => 'IG1'], $ws);
    Http::fake(['*' => Http::response(['success' => true])]);
    $this->actingAs(chanact_admin());

    $this->post(route('admin.channels.resubscribe', $wa), ['reason' => 'Webhook missing'])->assertRedirect();
    $this->post(route('admin.channels.resubscribe', $ig), ['reason' => 'Webhook missing'])->assertRedirect();

    Http::assertSent(fn (HttpRequest $r) => $r->method() === 'POST' && str_contains($r->url(), 'graph.facebook.com/v23.0/WABA1/subscribed_apps'));
    Http::assertSent(fn (HttpRequest $r) => $r->method() === 'POST' && str_contains($r->url(), 'graph.instagram.com')
        && str_contains($r->url(), '/IG1/subscribed_apps') && str_contains(urldecode($r->url()), 'comments'));
    expect(chanact_audits('admin.channel_resubscribed'))->toBe(2);
});

it('marks the channel needs_reauth when Meta rejects the token on resubscribe', function (): void {
    [, $channel] = chanact_channel(['webhook_subscribed' => false]);
    Http::fake(['*' => Http::response(['error' => ['code' => 190, 'error_subcode' => 460, 'message' => 'Session invalidated', 'type' => 'OAuthException']], 400)]);
    $this->actingAs(chanact_admin());

    $this->post(route('admin.channels.resubscribe', $channel), ['reason' => 'Webhook missing'])
        ->assertRedirect()->assertSessionHas('toast', fn ($t) => is_array($t) && $t['type'] === 'error');

    $fresh = chanact_fresh($channel);
    expect($fresh->status)->toBe(ChannelStatus::NeedsReauth)
        ->and($fresh->health['issue'])->toBe('token_invalid')
        ->and(CurrentWorkspace::bypass(fn () => AuditLog::query()->where('action', 'admin.channel_resubscribed')->sole()->diff['result']))->toBe('needs_reauth');
});

it('requires a reason to resubscribe or notify', function (): void {
    [, $channel] = chanact_channel();
    $this->actingAs(chanact_admin());

    $this->post(route('admin.channels.resubscribe', $channel), ['reason' => ''])->assertSessionHasErrors('reason');
    $this->post(route('admin.channels.notify', $channel), [])->assertSessionHasErrors('reason');
    $this->post(route('admin.channels.bulk'), ['action' => 'notify', 'ids' => [$channel->id]])->assertSessionHasErrors('reason');
    $this->post(route('admin.channels.bulk'), ['action' => 'delete', 'ids' => [$channel->id], 'reason' => 'whatever'])->assertSessionHasErrors('action');
    Http::assertNothingSent();
});

it('notifies the owner and admins in their own locale, once per channel per 24 h', function (): void {
    Notification::fake();
    $ws = Workspace::factory()->create(['name' => 'Gadget Bari BD']);
    $owner = User::factory()->withWorkspace($ws, MemberRole::Owner)->create(['locale' => 'bn']);
    $admin = User::factory()->withWorkspace($ws, MemberRole::Admin)->create(['locale' => 'en']);
    $agent = User::factory()->withWorkspace($ws, MemberRole::Agent)->create();
    [, $channel] = chanact_channel(['status' => ChannelStatus::NeedsReauth], $ws);
    $this->actingAs(chanact_admin());

    $this->post(route('admin.channels.notify', $channel), ['reason' => 'Token expired after password change'])
        ->assertRedirect()->assertSessionHas('toast');

    Notification::assertSentTo($owner, ChannelAttentionNotification::class, function (ChannelAttentionNotification $n, array $via) use ($owner) {
        expect($n->locale)->toBe('bn')->and($via)->toContain('mail')
            ->and($n->toArray($owner)['url'])->toBe('/channels')
            ->and($n->titleKey())->toBe('admin_channels.notification.reconnect.title');
        app()->setLocale('bn');
        expect($n->toMail($owner)->subject)->toContain('আবার কানেক্ট করুন')->toContain('Facebook Messenger');
        app()->setLocale('en');

        return true;
    });
    Notification::assertSentTo($admin, ChannelAttentionNotification::class, fn ($n) => $n->locale === 'en');
    Notification::assertNotSentTo($agent, ChannelAttentionNotification::class);
    expect(chanact_audits('admin.channel_tenant_notified'))->toBe(1);

    // Second attempt inside 24 h is refused.
    $this->post(route('admin.channels.notify', $channel), ['reason' => 'Reminder again'])
        ->assertRedirect()->assertSessionHas('toast', fn ($t) => ($t['code'] ?? null) === 'RATE_LIMITED');
    expect(chanact_audits('admin.channel_tenant_notified'))->toBe(1);

    // After 24 h it is allowed again.
    $this->travel(25)->hours();
    $this->flushSession();
    $this->actingAs(chanact_admin()); // a fresh admin session (admin sessions expire long before 25 h)
    $this->post(route('admin.channels.notify', $channel), ['reason' => 'Reminder after a day'])->assertRedirect();
    expect(chanact_audits('admin.channel_tenant_notified'))->toBe(2);
});

it('runs bulk actions and skips tenants notified in the last 24 h', function (): void {
    Notification::fake();
    $ws = Workspace::factory()->create();
    User::factory()->withWorkspace($ws, MemberRole::Owner)->create();
    [, $a] = chanact_channel(['external_id' => 'PAGE_A'], $ws);
    [, $b] = chanact_channel(['external_id' => 'PAGE_B'], $ws);
    [, $c] = chanact_channel(['type' => ChannelType::Whatsapp, 'external_id' => 'PNID9', 'external_parent_id' => 'WABA9'], $ws);
    Http::fake([
        'graph.facebook.com/*/PAGE_A/*' => Http::response(['success' => true]),
        'graph.facebook.com/*/PAGE_B/*' => Http::response(['error' => ['code' => 190, 'message' => 'Expired', 'type' => 'OAuthException']], 400),
        'graph.facebook.com/*/WABA9/*' => Http::response(['error' => ['code' => 1, 'message' => 'Temporary', 'type' => 'OAuthException']], 500),
    ]);
    $this->actingAs(chanact_admin());

    $this->post(route('admin.channels.bulk'), ['action' => 'resubscribe', 'ids' => [$a->id, $b->id, $c->id], 'reason' => 'Incident #12 webhook drop'])
        ->assertRedirect()->assertSessionHas('toast', fn ($t) => $t['type'] === 'warning' && str_contains($t['message'], 'Re-subscribed 1 channels'));
    expect(chanact_fresh($b)->status)->toBe(ChannelStatus::NeedsReauth)
        ->and(chanact_audits('admin.channel_resubscribed'))->toBe(3);

    $this->post(route('admin.channels.notify', $a), ['reason' => 'Single nudge first'])->assertRedirect();
    $this->post(route('admin.channels.bulk'), ['action' => 'notify', 'ids' => [$a->id, $b->id], 'reason' => 'Reconnect reminders'])
        ->assertSessionHas('toast', fn ($t) => str_contains($t['message'], 'Notified 1 tenants. 1 skipped'));
    expect(chanact_audits('admin.channel_tenant_notified'))->toBe(2);
});

it('bulk re-checks and shows rate-limit state on the channel health page', function (): void {
    [$ws, $channel] = chanact_channel(['status' => ChannelStatus::NeedsReauth, 'access_token' => null]);
    $this->actingAs(chanact_admin());

    $this->post(route('admin.channels.bulk'), ['action' => 'recheck', 'ids' => [$channel->id]])
        ->assertSessionHas('toast', fn ($t) => str_contains($t['message'], 'Re-checked 1 channels'));
    expect(chanact_audits('admin.channel_rechecked'))->toBe(1);
    Http::assertNothingSent(); // no token: marked invalid without calling Meta

    $this->get(route('admin.channels.index', ['health' => 'broken']))->assertOk()
        ->assertInertia(fn (Assert $p) => $p->component('admin/channels/index')
            ->where('channels.0.id', $channel->id)
            ->where('channels.0.last_notified_at', null)
            ->where('broken_ids.0', $channel->id)
            ->where('reauth.count', 1)
            ->where('reauth.notifiable', 1));

    $this->get(route('admin.channels.index', ['health' => 'all', 'issue' => 'webhook_missing']))->assertOk()
        ->assertInertia(fn (Assert $p) => $p->where('counts.all', 0));
});

it('returns 404 for an unknown channel', function (): void {
    $this->actingAs(chanact_admin());

    $this->post(route('admin.channels.recheck', '01900000-0000-7000-8000-000000000000'))->assertNotFound();
});
