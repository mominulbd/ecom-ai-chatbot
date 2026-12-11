<?php

declare(strict_types=1);

use App\Enums\DeliveryStatus;
use App\Enums\MemberRole;
use App\Enums\SenderType;
use App\Exceptions\DomainException;
use App\Jobs\TikTok\SendTikTokMessage;
use App\Models\Channel;
use App\Models\Conversation;
use App\Models\FeatureFlag;
use App\Models\Message;
use App\Services\TikTok\TikTokDmWindow;
use App\Support\Features;
use App\Support\Tenancy\CurrentWorkspace;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Http;

require_once __DIR__.'/helpers.php';

beforeEach(function (): void {
    ttConfigure();
});

function ttDmOn(): void
{
    config(['services.tiktok.business_messaging_status' => 'approved']);
    FeatureFlag::query()->updateOrCreate(['key' => 'tiktok_dm'], ['enabled' => true, 'rollout_percent' => 100, 'is_kill_switch' => false]);
    Features::flush();
}

function ttConversation(Channel $channel, ?string $threadId = 'conv-1'): Conversation
{
    return CurrentWorkspace::runAs($channel->workspace_id, function () use ($channel, $threadId) {
        $c = Conversation::factory()->create(['channel_id' => $channel->id]);
        if ($threadId !== null) {
            $c->contactIdentity->forceFill(['profile' => ['tiktok_conversation_id' => $threadId]])->save();
        }

        return $c;
    });
}

/** @param list<array{0: 'in'|'out', 1: CarbonImmutable}> $timeline */
function ttTimeline(Conversation $c, array $timeline): void
{
    CurrentWorkspace::runAs($c->workspace_id, function () use ($c, $timeline): void {
        foreach ($timeline as [$dir, $at]) {
            $f = Message::factory()->state(['conversation_id' => $c->id, 'channel_id' => $c->channel_id, 'sent_at' => $at]);
            ($dir === 'out' ? $f->outbound(SenderType::Agent) : $f)->create();
        }
    });
}

it('never lets the business start a TikTok conversation', function (): void {
    [, $ws] = $this->member();
    $c = ttConversation(ttChannel($ws));

    $w = CurrentWorkspace::runAs($ws, fn () => TikTokDmWindow::for($c));
    expect($w->state)->toBe('closed')->and($w->blockedCode)->toBe('WINDOW_CLOSED');
});

it('allows 10 messages within 48 h of the customer\'s first message', function (): void {
    [, $ws] = $this->member();
    $c = ttConversation(ttChannel($ws));
    $now = CarbonImmutable::now();
    ttTimeline($c, [['in', $now->subHours(2)], ...array_fill(0, 9, ['out', $now->subHour()])]);

    $w = CurrentWorkspace::runAs($ws, fn () => TikTokDmWindow::for($c, $now));
    expect($w->state)->toBe('limited')->and($w->remaining)->toBe(1)->and($w->canSend())->toBeTrue();

    ttTimeline($c, [['out', $now->subMinutes(30)]]);
    $w = CurrentWorkspace::runAs($ws, fn () => TikTokDmWindow::for($c, $now));
    expect($w->remaining)->toBe(0)->and($w->blockedCode)->toBe('TIKTOK_DM_LIMIT_REACHED');
    expect(fn () => $w->assertCanSend())->toThrow(DomainException::class);
});

it('is unlimited for 48 h after the customer replies', function (): void {
    [, $ws] = $this->member();
    $c = ttConversation(ttChannel($ws));
    $now = CarbonImmutable::now();
    ttTimeline($c, [['in', $now->subHours(5)], ...array_fill(0, 10, ['out', $now->subHours(4)]), ['in', $now->subHour()]]);

    $w = CurrentWorkspace::runAs($ws, fn () => TikTokDmWindow::for($c, $now));
    expect($w->state)->toBe('open')->and($w->remaining)->toBeNull()->and($w->canSend())->toBeTrue();
});

it('allows 3 more messages after 48 h of silence, then closes', function (): void {
    [, $ws] = $this->member();
    $c = ttConversation(ttChannel($ws));
    $now = CarbonImmutable::now();
    ttTimeline($c, [['in', $now->subHours(60)], ['out', $now->subHours(59)], ['out', $now->subHours(5)], ['out', $now->subHours(4)]]);

    $w = CurrentWorkspace::runAs($ws, fn () => TikTokDmWindow::for($c, $now));
    expect($w->state)->toBe('after_window')->and($w->remaining)->toBe(1);

    ttTimeline($c, [['out', $now->subHour()]]);
    $w = CurrentWorkspace::runAs($ws, fn () => TikTokDmWindow::for($c, $now));
    expect($w->state)->toBe('closed')->and($w->blockedCode)->toBe('WINDOW_CLOSED');
});

it('exposes the window over the API and 404s across workspaces', function (): void {
    [, $other] = $this->member();
    $foreign = ttConversation(ttChannel($other));
    [, $ws] = $this->apiAsMember(MemberRole::Agent);
    $c = ttConversation(ttChannel($ws));
    ttTimeline($c, [['in', CarbonImmutable::now()->subHour()]]);

    $this->getJson("/api/v1/tiktok/conversations/{$c->id}/window")->assertOk()
        ->assertJsonPath('data.state', 'limited')->assertJsonPath('data.remaining', 10)->assertJsonPath('data.can_send', true);
    $this->getJson("/api/v1/tiktok/conversations/{$foreign->id}/window")->assertNotFound();
});

function ttQueued(Conversation $c, string $text = 'জি আপু, আছে'): Message
{
    return CurrentWorkspace::runAs($c->workspace_id, fn () => Message::factory()->outbound(SenderType::Agent)->create([
        'conversation_id' => $c->id, 'channel_id' => $c->channel_id, 'delivery_status' => DeliveryStatus::Queued,
        'content' => ['type' => 'text', 'text' => $text], 'text' => $text, 'external_id' => null, 'sent_at' => now(),
    ]));
}

it('fails queued DMs while the tiktok_dm flag is off', function (): void {
    [, $ws] = $this->member();
    $c = ttConversation(ttChannel($ws));
    ttTimeline($c, [['in', CarbonImmutable::now()->subHour()]]);
    $m = ttQueued($c);
    Http::fake();

    SendTikTokMessage::dispatchSync((string) $ws->id, (string) $m->id);

    expect(CurrentWorkspace::runAs($ws, fn () => $m->fresh())->delivery_status)->toBe(DeliveryStatus::Failed);
    Http::assertNothingSent();
});

it('sends a DM via /business/message/send/ inside the window', function (): void {
    ttDmOn();
    [, $ws] = $this->member();
    $channel = ttChannel($ws);
    $c = ttConversation($channel, 'conv-42');
    ttTimeline($c, [['in', CarbonImmutable::now()->subHour()]]);
    $m = ttQueued($c);
    Http::fake([TT_API.'/business/message/send/' => Http::response(ttOk(['message' => ['message_id' => 'tt-msg-1']]))]);

    SendTikTokMessage::dispatchSync((string) $ws->id, (string) $m->id);

    $m = CurrentWorkspace::runAs($ws, fn () => $m->fresh());
    expect($m->delivery_status)->toBe(DeliveryStatus::Sent)->and($m->external_id)->toBe('tt-msg-1');
    Http::assertSent(fn ($r) => $r['business_id'] === $channel->external_id && $r['recipient_type'] === 'CONVERSATION'
        && $r['recipient'] === 'conv-42' && $r['message_type'] === 'TEXT' && $r['text']['body'] === 'জি আপু, আছে');
});

it('refuses to send a DM once the 10-message limit is used', function (): void {
    ttDmOn();
    [, $ws] = $this->member();
    $c = ttConversation(ttChannel($ws));
    $now = CarbonImmutable::now();
    ttTimeline($c, [['in', $now->subHours(2)], ...array_fill(0, 10, ['out', $now->subHour()])]);
    $m = ttQueued($c);
    Http::fake();

    SendTikTokMessage::dispatchSync((string) $ws->id, (string) $m->id);

    $m = CurrentWorkspace::runAs($ws, fn () => $m->fresh());
    expect($m->delivery_status)->toBe(DeliveryStatus::Failed)->and((string) $m->error_code)->toBe('TIKTOK_DM_LIMIT_REACHED');
    Http::assertNothingSent();
});
