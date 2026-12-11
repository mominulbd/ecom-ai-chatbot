<?php

declare(strict_types=1);

use App\Actions\TikTok\StartTikTokConnection;
use App\Enums\ChannelStatus;
use App\Enums\ChannelType;
use App\Enums\MemberRole;
use App\Jobs\TikTok\RefreshTikTokTokens;
use App\Jobs\TikTok\SyncTikTokComments;
use App\Models\Channel;
use App\Services\TikTok\TikTokAccounts;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;

require_once __DIR__.'/helpers.php';

beforeEach(function (): void {
    ttConfigure();
    Bus::fake([SyncTikTokComments::class]);
    Http::preventStrayRequests();
    Http::allowStrayRequests(['http://[::1]:5173/*', 'http://127.0.0.1:5173/*', 'http://localhost:5173/*']);
});

it('returns a TikTok authorize URL with a one-time state (API)', function (): void {
    $this->apiAsMember(MemberRole::Owner);

    $res = $this->postJson('/api/v1/tiktok/connect-url')->assertOk();
    $url = $res->json('data.url');

    expect($url)->toStartWith('https://www.tiktok.com/v2/auth/authorize')
        ->and($url)->toContain('client_key=test-app')
        ->and($url)->toContain(urlencode('https://app.test/tiktok/callback/'))
        ->and($url)->toContain('comment.list');
    parse_str((string) parse_url($url, PHP_URL_QUERY), $q);
    expect(Cache::get(StartTikTokConnection::cacheKey($q['state'])))->toBeArray();
});

it('refuses the connect URL when TikTok keys are missing', function (): void {
    config(['services.tiktok.app_id' => null, 'services.tiktok.app_secret' => null]);
    $this->apiAsMember(MemberRole::Owner);

    $this->postJson('/api/v1/tiktok/connect-url')->assertStatus(503)->assertJsonPath('code', 'TIKTOK_NOT_CONFIGURED');
});

it('denies agents the connect URL', function (): void {
    $this->apiAsMember(MemberRole::Agent);

    $this->postJson('/api/v1/tiktok/connect-url')->assertForbidden();
});

it('exchanges the auth code and stores encrypted tokens on a tiktok channel', function (): void {
    [$user, $ws] = $this->actingAsMember(MemberRole::Owner);
    $start = app(StartTikTokConnection::class)->handle($ws, $user, 'web');

    Http::fake([
        TT_API.'/tt_user/oauth2/token/' => Http::response(ttOk([
            'access_token' => 'act-new', 'expires_in' => 86400, 'open_id' => 'open-123',
            'refresh_token' => 'rft-new', 'refresh_token_expires_in' => 31536000,
            'scope' => 'user.info.basic,comment.list,comment.list.manage', 'token_type' => 'Bearer',
        ])),
        TT_API.'/business/get/*' => Http::response(ttOk(['username' => 'dhakafashion', 'display_name' => 'Dhaka Fashion', 'profile_image' => 'https://p.test/a.jpg'])),
    ]);

    $this->get('/tiktok/callback?state='.$start['state'].'&code=abc')->assertRedirect('/tiktok?connected=1');

    $channel = CurrentWorkspace::runAs($ws, fn () => Channel::query()->where('type', ChannelType::Tiktok)->sole());
    expect($channel->external_id)->toBe('open-123')
        ->and($channel->username)->toBe('dhakafashion')
        ->and($channel->access_token)->toBe('act-new')
        ->and($channel->refresh_token)->toBe('rft-new')
        ->and($channel->status)->toBe(ChannelStatus::Active)
        ->and($channel->token_expires_at->isFuture())->toBeTrue();

    $raw = DB::table('channels')->where('id', $channel->id)->first();
    expect($raw->access_token)->not->toBe('act-new')->and($raw->refresh_token)->not->toBe('rft-new');

    Http::assertSent(fn ($r) => str_contains($r->url(), '/tt_user/oauth2/token/') && $r['auth_code'] === 'abc' && $r['grant_type'] === 'authorization_code');
    Bus::assertDispatched(SyncTikTokComments::class);
});

it('rejects a reused or unknown state', function (): void {
    $this->actingAsMember(MemberRole::Owner);

    $this->get('/tiktok/callback?state=nope&code=abc')->assertRedirect('/tiktok');
    Http::assertNothingSent();
});

it('refuses an account already live in another workspace', function (): void {
    [, $other] = $this->member();
    ttChannel($other, ['external_id' => 'open-123']);
    [$user, $ws] = $this->actingAsMember(MemberRole::Owner);
    $start = app(StartTikTokConnection::class)->handle($ws, $user, 'web');
    Http::fake([
        TT_API.'/tt_user/oauth2/token/' => Http::response(ttOk(['access_token' => 'a', 'expires_in' => 86400, 'open_id' => 'open-123', 'refresh_token' => 'r', 'refresh_token_expires_in' => 100, 'scope' => ''])),
        TT_API.'/business/get/*' => Http::response(ttOk([])),
    ]);

    $this->get('/tiktok/callback?state='.$start['state'].'&code=abc')->assertRedirect('/tiktok');
    expect(CurrentWorkspace::runAs($ws, fn () => Channel::query()->count()))->toBe(0);
});

it('refreshes expiring access tokens', function (): void {
    [, $ws] = $this->member();
    $channel = ttChannel($ws, ['token_expires_at' => now()->addMinutes(30)]);
    Http::fake([TT_API.'/tt_user/oauth2/refresh_token/' => Http::response(ttOk([
        'access_token' => 'act-2', 'expires_in' => 86400, 'open_id' => $channel->external_id,
        'refresh_token' => 'rft-2', 'refresh_token_expires_in' => 31536000, 'scope' => 'comment.list',
    ]))]);

    (new RefreshTikTokTokens)->handle(app(TikTokAccounts::class));

    $channel = CurrentWorkspace::bypass(fn () => $channel->fresh());
    expect($channel->access_token)->toBe('act-2')->and($channel->refresh_token)->toBe('rft-2')
        ->and($channel->token_expires_at->gt(now()->addHours(20)))->toBeTrue();
    Http::assertSent(fn ($r) => $r['grant_type'] === 'refresh_token' && $r['refresh_token'] === 'rft-1');
});

it('marks the channel needs_reauth when the refresh token is rejected', function (): void {
    [, $ws] = $this->member();
    $channel = ttChannel($ws, ['token_expires_at' => now()->addMinutes(5)]);
    Http::fake([TT_API.'/tt_user/oauth2/refresh_token/' => Http::response(['code' => 40104, 'message' => 'refresh token invalid', 'data' => []])]);

    (new RefreshTikTokTokens)->handle(app(TikTokAccounts::class));

    expect(CurrentWorkspace::bypass(fn () => $channel->fresh())->status)->toBe(ChannelStatus::NeedsReauth);
});

it('shows status, saves settings and disconnects (web + API)', function (): void {
    [, $ws] = $this->apiAsMember(MemberRole::Owner);
    ttChannel($ws);
    Http::fake([TT_API.'/tt_user/oauth2/revoke/' => Http::response(ttOk())]);

    $this->getJson('/api/v1/tiktok')->assertOk()
        ->assertJsonPath('data.configured', true)
        ->assertJsonPath('data.approvals.comments', 'approved')
        ->assertJsonPath('data.dm_enabled', false)
        ->assertJsonPath('data.channel.username', 'dhakafashion')
        ->assertJsonMissingPath('data.channel.access_token');

    $this->patchJson('/api/v1/tiktok/settings', ['comment_reply_mode' => 'nope'])->assertUnprocessable();
    $this->patchJson('/api/v1/tiktok/settings', ['comment_reply_mode' => 'auto'])->assertOk()->assertJsonPath('data.channel.settings.comment_reply_mode', 'auto');

    $this->deleteJson('/api/v1/tiktok')->assertOk();
    $this->getJson('/api/v1/tiktok')->assertJsonPath('data.channel.status', 'disconnected');
});

it('denies agents settings and disconnect but lets them read status', function (): void {
    [, $ws] = $this->apiAsMember(MemberRole::Agent);
    ttChannel($ws);

    $this->getJson('/api/v1/tiktok')->assertOk();
    $this->patchJson('/api/v1/tiktok/settings', ['comment_reply_mode' => 'auto'])->assertForbidden();
    $this->deleteJson('/api/v1/tiktok')->assertForbidden();
});

it('renders the TikTok page', function (): void {
    [, $ws] = $this->actingAsMember(MemberRole::Owner);
    $channel = ttChannel($ws);
    ttComment($channel);

    $this->get('/tiktok')->assertOk()->assertInertia(fn ($p) => $p->component('tiktok/index')
        ->where('status.channel.username', 'dhakafashion')
        ->has('comments.data', 1)
        ->where('canManage', true));
});
