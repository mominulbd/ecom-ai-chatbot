<?php

declare(strict_types=1);

use App\Enums\ChannelType;
use App\Services\Meta\Adapters\ChannelAdapter;
use App\Services\Meta\Data\ChannelCredentials;
use App\Services\Meta\Data\SendOptions;
use App\Services\Meta\Exceptions\MetaApiException;
use App\Services\Meta\Exceptions\MetaErrorKind;
use App\Services\Meta\MetaChannels;
use App\Services\Meta\WebhookParser;
use Illuminate\Support\Facades\Http;

beforeEach(function (): void {
    Http::preventStrayRequests();
    config(['services.meta.graph_version' => 'v23.0', 'services.meta.app_secret' => 's']);
});

function adapter(ChannelType $t): ChannelAdapter
{
    return app(MetaChannels::class)->adapter($t);
}

it('splits long messenger text and uses the HUMAN_AGENT tag when asked', function (): void {
    Http::fake(['graph.facebook.com/*' => Http::sequence()->push(['message_id' => 'a'])->push(['message_id' => 'b'])]);
    $res = adapter(ChannelType::Messenger)->sendText(new ChannelCredentials('T', 'PAGE1'), 'PSID', str_repeat('অ', 2500), new SendOptions(humanAgentTag: true));

    expect($res->externalMessageIds)->toBe(['a', 'b']);
    Http::assertSentCount(2);
    Http::assertSent(fn ($r) => $r['messaging_type'] === 'MESSAGE_TAG' && $r['tag'] === 'HUMAN_AGENT' && mb_strlen($r['message']['text']) <= 2000);
});

it('sends instagram through graph.instagram.com with a bearer token', function (): void {
    Http::fake(['graph.instagram.com/*' => Http::response(['message_id' => 'ig1'])]);
    adapter(ChannelType::Instagram)->sendText(new ChannelCredentials('IGTOKEN', 'IG1'), 'IGSID', 'hello');

    Http::assertSent(fn ($r) => str_starts_with($r->url(), 'https://graph.instagram.com/') && $r->hasHeader('Authorization', 'Bearer IGTOKEN'));
});

it('sends WhatsApp interactive buttons for up to three quick replies', function (): void {
    Http::fake(['graph.facebook.com/*' => Http::response(['messages' => [['id' => 'wamid.1']]])]);
    adapter(ChannelType::Whatsapp)->sendQuickReplies(new ChannelCredentials('T', 'PHONE1', 'WABA1'), '8801711000001', 'সাইজ?', [
        ['title' => 'M', 'payload' => 'SIZE:M'], ['title' => 'L', 'payload' => 'SIZE:L'],
    ]);

    Http::assertSent(fn ($r) => $r['type'] === 'interactive' && $r['interactive']['type'] === 'button' && count($r['interactive']['action']['buttons']) === 2);
});

it('classifies Meta errors without leaking the token', function (): void {
    Http::fake(['graph.facebook.com/*' => Http::response(['error' => ['code' => 10, 'error_subcode' => 2018278, 'message' => 'outside of allowed window', 'type' => 'OAuthException']], 400)]);

    try {
        adapter(ChannelType::Messenger)->sendText(new ChannelCredentials('SECRET-PAGE-TOKEN', 'PAGE1'), 'PSID', 'hi');
        $this->fail('expected exception');
    } catch (MetaApiException $e) {
        expect($e->kind)->toBe(MetaErrorKind::WindowClosed)
            ->and($e->errorCode())->toBe('CHANNEL_WINDOW_CLOSED')
            ->and($e->getMessage())->not->toContain('SECRET-PAGE-TOKEN')
            ->and(print_r(new ChannelCredentials('SECRET-PAGE-TOKEN', 'PAGE1'), true))->not->toContain('SECRET-PAGE-TOKEN');
    }
});

it('replies to and hides facebook comments', function (): void {
    Http::fake(['graph.facebook.com/*' => Http::response(['id' => 'C2', 'success' => true])]);
    $a = adapter(ChannelType::FbComments);
    $a->replyToComment(new ChannelCredentials('T', 'PAGE1'), 'C1', 'ইনবক্সে দেখুন');
    $a->hideComment(new ChannelCredentials('T', 'PAGE1'), 'C1', true);

    Http::assertSent(fn ($r) => str_contains($r->url(), '/C1/comments') && $r['message'] === 'ইনবক্সে দেখুন');
    Http::assertSent(fn ($r) => str_contains($r->url(), '/C1?') && in_array($r['is_hidden'], [true, 'true'], true));
});

it('parses instagram, whatsapp media and echo events', function (): void {
    $parser = new WebhookParser('111', null);
    $items = $parser->parse(['object' => 'whatsapp_business_account', 'entry' => [['id' => 'WABA1', 'changes' => [['field' => 'messages', 'value' => [
        'metadata' => ['phone_number_id' => 'PHONE1'],
        'contacts' => [['wa_id' => '8801711000001', 'profile' => ['name' => 'Rafi']]],
        'messages' => [['from' => '8801711000001', 'id' => 'wamid.V', 'timestamp' => '1765400000', 'type' => 'audio', 'audio' => ['id' => 'MEDIA1', 'mime_type' => 'audio/ogg; codecs=opus', 'voice' => true]]],
    ]]]]]]);

    expect($items)->toHaveCount(1)
        ->and($items[0]->accountId)->toBe('PHONE1')
        ->and($items[0]->data->media[0]->providerMediaId ?? null)->toBe('MEDIA1')
        ->and($items[0]->data->media[0]->voice)->toBeTrue();

    $echo = $parser->parse(['object' => 'instagram', 'entry' => [['id' => 'IG1', 'time' => 1, 'messaging' => [[
        'sender' => ['id' => 'IG1'], 'recipient' => ['id' => 'IGSID'], 'timestamp' => 1765400000000,
        'message' => ['mid' => 'm.ig', 'text' => 'hi', 'is_echo' => true],
    ]]]]]);
    expect($echo[0]->data->inbound)->toBeFalse()->and($echo[0]->channelType)->toBe(ChannelType::Instagram);
});
