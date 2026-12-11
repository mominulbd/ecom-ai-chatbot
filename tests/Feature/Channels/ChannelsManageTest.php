<?php

declare(strict_types=1);

use App\Actions\Channels\ChannelStatusUpdater;
use App\Enums\ChannelStatus;
use App\Enums\DeliveryStatus;
use App\Enums\MemberRole;
use App\Enums\MessageDirection;
use App\Enums\SenderType;
use App\Http\Requests\Channels\DisconnectChannelRequest;
use App\Jobs\Channels\SendOutboundMessage;
use App\Models\Channel;
use App\Models\Conversation;
use App\Models\Message;
use App\Models\Workspace;
use App\Services\Channels\SendRateLimiter;
use App\Services\Meta\MetaChannels;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Inertia\Testing\AssertableInertia as Assert;

beforeEach(function (): void {
    Http::preventStrayRequests();
    Http::allowStrayRequests(['http://[::1]:5173/*', 'http://127.0.0.1:5173/*', 'http://localhost:5173/*']);
    config([
        'services.meta.app_id' => '111',
        'services.meta.app_secret' => 'secret-current',
        'services.meta.flb_config_id' => 'CFG1',
        'services.meta.wa_es_config_id' => 'CFG2',
        'services.meta.graph_version' => 'v23.0',
    ]);
});

function queuedOutbound(Workspace $ws, array $channelAttrs = [], array $convAttrs = []): Message
{
    return CurrentWorkspace::runAs($ws, function () use ($channelAttrs, $convAttrs) {
        $channel = Channel::factory()->create(['external_id' => 'PAGE1'] + $channelAttrs);
        $conv = Conversation::factory()->create(['channel_id' => $channel->id] + $convAttrs);

        return Message::factory()->create([
            'conversation_id' => $conv->id, 'direction' => MessageDirection::Outbound, 'sender_type' => SenderType::Agent,
            'content' => ['type' => 'text', 'text' => 'জি আপু'], 'text' => 'জি আপু', 'external_id' => null, 'delivery_status' => DeliveryStatus::Queued,
        ]);
    });
}

it('sends a queued message through the Send API', function (): void {
    Http::fake(['graph.facebook.com/*' => Http::response(['recipient_id' => 'PSID', 'message_id' => 'm.out.1'])]);
    $ws = Workspace::factory()->create();
    $m = queuedOutbound($ws);

    CurrentWorkspace::runAs($ws, fn () => (new SendOutboundMessage((string) $m->id))->handle(app(MetaChannels::class), app(SendRateLimiter::class), app(ChannelStatusUpdater::class)));

    $fresh = CurrentWorkspace::runAs($ws, fn () => $m->fresh());
    expect($fresh->delivery_status)->toBe(DeliveryStatus::Sent)->and($fresh->external_id)->toBe('m.out.1');
    Http::assertSent(fn ($r) => str_contains($r->url(), '/PAGE1/messages') && $r['messaging_type'] === 'RESPONSE' && $r['message']['text'] === 'জি আপু');
});

it('fails outside the 24h window and marks needs_reauth on token errors', function (): void {
    $ws = Workspace::factory()->create();
    $closed = queuedOutbound($ws, [], ['last_customer_message_at' => now()->subDays(3)]);
    $run = fn (Message $m) => CurrentWorkspace::runAs($ws, fn () => dispatch_sync(new SendOutboundMessage((string) $m->id)));

    Http::fake(['*' => Http::response(['error' => ['code' => 190, 'error_subcode' => 460, 'message' => 'Session invalidated', 'type' => 'OAuthException']], 400)]);
    $run($closed);
    expect(CurrentWorkspace::runAs($ws, fn () => $closed->fresh()->error_code))->toBe('CHANNEL_WINDOW_CLOSED');
    Http::assertNothingSent();

    $open = CurrentWorkspace::runAs($ws, function () {
        $conv = Conversation::factory()->create();

        return Message::factory()->create(['conversation_id' => $conv->id, 'direction' => MessageDirection::Outbound, 'sender_type' => SenderType::Agent, 'external_id' => null, 'delivery_status' => DeliveryStatus::Queued]);
    });
    $run($open);
    CurrentWorkspace::runAs($ws, function () use ($open): void {
        expect($open->fresh()->error_code)->toBe('CHANNEL_NEEDS_REAUTH')
            ->and(Channel::query()->find($open->channel_id)->status)->toBe(ChannelStatus::NeedsReauth);
    });
});

it('renders the overview for owners and forbids agents', function (): void {
    [, $ws] = $this->actingAsMember();
    CurrentWorkspace::runAs($ws, function (): void {
        Channel::factory()->create(['name' => 'Demo Fashion BD']);
        Channel::factory()->whatsapp()->create(['status' => ChannelStatus::NeedsReauth]);
    });

    $this->get('/channels')->assertOk()->assertInertia(fn (Assert $p) => $p
        ->component('channels/index')
        ->has('channels', 2)
        ->where('kpis.broken', 1)
        ->missing('channels.0.access_token')
        ->has('confirmations')
        ->has('meta'));

    $this->actingAsMember(MemberRole::Agent);
    $this->get('/channels')->assertForbidden();
});

it('hides other workspaces channels', function (): void {
    $this->actingAsMember();
    $foreign = CurrentWorkspace::runAs(Workspace::factory()->create(), fn () => Channel::factory()->create());

    $this->patch("/channels/{$foreign->id}", ['ai_enabled' => false])->assertNotFound();
    $this->delete("/channels/{$foreign->id}", ['confirm' => '0000'])->assertNotFound();
});

it('toggles AI and disconnects only with the right confirmation digits', function (): void {
    Http::fake(['*' => Http::response(['success' => true])]);
    [, $ws] = $this->actingAsMember();
    $channel = CurrentWorkspace::runAs($ws, fn () => Channel::factory()->create(['external_id' => '100200300404321']));

    $this->patch("/channels/{$channel->id}", ['ai_enabled' => false])->assertRedirect();
    expect(CurrentWorkspace::runAs($ws, fn () => $channel->fresh()->ai_enabled))->toBeFalse();

    $this->delete("/channels/{$channel->id}", ['confirm' => '9999'])->assertSessionHasErrors('confirm');
    $this->delete("/channels/{$channel->id}", ['confirm' => DisconnectChannelRequest::confirmationFor($channel)])->assertRedirect();

    $fresh = CurrentWorkspace::runAs($ws, fn () => $channel->fresh());
    expect($fresh->disconnected_at)->not->toBeNull()->and($fresh->status)->toBe(ChannelStatus::Disconnected);
});

it('connects facebook pages through login, page picker and subscribe', function (): void {
    Http::fake([
        'graph.facebook.com/v23.0/oauth/access_token*' => Http::response(['access_token' => 'USER-TOKEN', 'expires_in' => 5000000]),
        'graph.facebook.com/v23.0/me/permissions*' => Http::response(['data' => [
            ['permission' => 'pages_messaging', 'status' => 'granted'], ['permission' => 'pages_show_list', 'status' => 'granted'],
            ['permission' => 'pages_manage_metadata', 'status' => 'granted'], ['permission' => 'pages_read_engagement', 'status' => 'granted'],
            ['permission' => 'pages_manage_engagement', 'status' => 'granted'], ['permission' => 'pages_read_user_content', 'status' => 'granted'],
            ['permission' => 'business_management', 'status' => 'granted'],
        ]]),
        'graph.facebook.com/v23.0/me/accounts*' => Http::response(['data' => [
            ['id' => '1001', 'name' => 'Demo Fashion BD', 'category' => 'Clothing', 'access_token' => 'PAGE-TOKEN-SECRET', 'tasks' => ['MANAGE', 'MESSAGING']],
        ]]),
        'graph.facebook.com/v23.0/me?*' => Http::response(['id' => 'U1', 'name' => 'Owner']),
        'graph.facebook.com/v23.0/1001/subscribed_apps*' => Http::response(['success' => true]),
        'graph.facebook.com/*' => Http::response(['data' => []]),
    ]);
    [, $ws] = $this->actingAsMember();

    $redirect = $this->get('/channels/facebook/connect')->assertRedirect()->headers->get('Location');
    expect($redirect)->toContain('facebook.com')->toContain('config_id=CFG1');
    parse_str((string) parse_url((string) $redirect, PHP_URL_QUERY), $q);

    $page = $this->get('/channels/facebook/callback?code=CODE&state='.urlencode($q['state']))->assertOk();
    $page->assertInertia(fn (Assert $p) => $p->component('channels/connect/facebook')->where('pages.0.id', '1001')->where('error', null));
    expect($page->getContent())->not->toContain('PAGE-TOKEN-SECRET');
    $session = $page->viewData('page')['props']['session'];

    $this->post('/channels/facebook/pages', ['session' => $session, 'page_ids' => ['1001'], 'enable_comments' => true])->assertRedirect('/channels');

    CurrentWorkspace::runAs($ws, function (): void {
        $types = Channel::query()->where('external_id', '1001')->pluck('type')->map->value->sort()->values()->all();
        expect($types)->toBe(['fb_comments', 'messenger']);
        expect(Channel::query()->where('external_id', '1001')->first()->access_token)->toBe('PAGE-TOKEN-SECRET');
    });
    expect(DB::table('channels')->where('external_id', '1001')->value('access_token'))->not->toBe('PAGE-TOKEN-SECRET');
    Http::assertSent(fn ($r) => str_contains($r->url(), '1001/subscribed_apps') && $r->method() === 'POST');
});

it('rejects a forged connect state', function (): void {
    Http::fake();
    $this->actingAsMember();
    $this->get('/channels/facebook/callback?code=CODE&state=forged')->assertInertia(fn (Assert $p) => $p->component('channels/connect/facebook')->where('error.code', fn ($c) => $c !== null));
    Http::assertNotSent(fn ($r) => str_contains($r->url(), 'oauth/access_token'));
});

it('lists, shows and updates channels over the API', function (): void {
    [, $ws] = $this->apiAsMember();
    $channel = CurrentWorkspace::runAs($ws, fn () => Channel::factory()->whatsapp()->create());

    $this->getJson('/api/v1/channels')->assertOk()
        ->assertJsonPath('data.0.id', $channel->id)
        ->assertJsonMissingPath('data.0.access_token')
        ->assertJsonStructure(['data' => [['id', 'type', 'status', 'health' => ['state', 'checks']]]]);
    $this->getJson("/api/v1/channels/{$channel->id}")->assertOk()->assertJsonPath('data.type', 'whatsapp');
    $this->patchJson("/api/v1/channels/{$channel->id}", ['ai_enabled' => false])->assertOk()->assertJsonPath('data.ai_enabled', false);
    $this->getJson('/api/v1/channels/config')->assertOk();

    $this->apiAsMember(MemberRole::Agent, $ws);
    $this->patchJson("/api/v1/channels/{$channel->id}", ['ai_enabled' => true])->assertForbidden();
});
