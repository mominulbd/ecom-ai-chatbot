<?php

declare(strict_types=1);

use App\Enums\AiMode;
use App\Enums\ChannelType;
use App\Enums\DeliveryStatus;
use App\Enums\MessageDirection;
use App\Enums\WaTemplateStatus;
use App\Events\Channels\OrderConfirmationPostback;
use App\Events\Inbox\ConversationCreated;
use App\Events\Inbox\ConversationUpdated;
use App\Events\Inbox\MessageCreated;
use App\Jobs\Ai\GenerateAiReply;
use App\Jobs\Ai\TranscribeVoiceNote;
use App\Jobs\Channels\DownloadInboundMedia;
use App\Models\AiSetting;
use App\Models\Channel;
use App\Models\Comment;
use App\Models\Conversation;
use App\Models\Message;
use App\Models\WebhookEvent;
use App\Models\WhatsappTemplate;
use App\Models\Workspace;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Http;
use Illuminate\Testing\TestResponse;

beforeEach(function (): void {
    Http::preventStrayRequests();
    Http::allowStrayRequests(['http://[::1]:5173/*', 'http://127.0.0.1:5173/*', 'http://localhost:5173/*']);
    config([
        'services.meta.app_id' => '111',
        'services.meta.app_secret' => 'secret-current',
        'services.meta.app_secret_previous' => 'secret-old',
        'services.meta.instagram_app_secret' => 'secret-ig',
        'services.meta.webhook_verify_token' => 'verify-me',
    ]);
    Http::fake(['*' => Http::response(['first_name' => 'Rafi', 'last_name' => 'Ahmed'])]);
    Bus::fake([GenerateAiReply::class, TranscribeVoiceNote::class, DownloadInboundMedia::class]);
});

function metaPost(object $test, array $body, string $secret = 'secret-current'): TestResponse
{
    $raw = json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

    return $test->call('POST', '/webhooks/meta', [], [], [], [
        'CONTENT_TYPE' => 'application/json',
        'HTTP_X_HUB_SIGNATURE_256' => 'sha256='.hash_hmac('sha256', $raw, $secret),
    ], $raw);
}

function pageChannel(?Workspace $ws = null, array $attrs = []): Channel
{
    $ws ??= Workspace::factory()->create();

    return CurrentWorkspace::runAs($ws, fn () => Channel::factory()->create(['external_id' => 'PAGE1'] + $attrs));
}

function messengerText(string $mid, string $text = 'দাম কত?', array $extra = []): array
{
    return ['object' => 'page', 'entry' => [['id' => 'PAGE1', 'time' => 1765400000000, 'messaging' => [[
        'sender' => ['id' => 'PSID1'], 'recipient' => ['id' => 'PAGE1'], 'timestamp' => 1765400000000,
        'message' => ['mid' => $mid, 'text' => $text] + $extra,
    ]]]]];
}

it('answers the verify handshake only with the right token', function (): void {
    $this->get('/webhooks/meta?hub.mode=subscribe&hub.verify_token=verify-me&hub.challenge=12345')->assertOk()->assertSee('12345');
    $this->get('/webhooks/meta?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=12345')->assertForbidden();
});

it('rejects a bad signature and accepts current and previous secrets', function (): void {
    $raw = json_encode(messengerText('m.bad'));
    $this->call('POST', '/webhooks/meta', [], [], [], ['CONTENT_TYPE' => 'application/json', 'HTTP_X_HUB_SIGNATURE_256' => 'sha256=deadbeef'], $raw)->assertUnauthorized();
    expect(WebhookEvent::query()->withoutGlobalScopes()->count())->toBe(0);

    pageChannel();
    metaPost($this, messengerText('m.prev'), 'secret-old')->assertOk();
    expect(WebhookEvent::query()->withoutGlobalScopes()->count())->toBe(1);
});

it('ingests a messenger message once, creates the conversation and dispatches the AI', function (): void {
    Event::fake([MessageCreated::class, ConversationCreated::class, ConversationUpdated::class]);
    $channel = pageChannel();
    CurrentWorkspace::runAs((string) $channel->workspace_id, fn () => AiSetting::query()->updateOrCreate([], ['enabled' => true, 'business_name' => 'Demo Shop', 'disclosure_text' => 'AI']));

    metaPost($this, messengerText('m.1'))->assertOk();
    metaPost($this, messengerText('m.1'))->assertOk(); // exact retry

    CurrentWorkspace::runAs((string) $channel->workspace_id, function () use ($channel): void {
        $messages = Message::query()->where('external_id', 'm.1')->get();
        expect($messages)->toHaveCount(1)
            ->and($messages[0]->direction)->toBe(MessageDirection::Inbound)
            ->and($messages[0]->content['text'] ?? null)->toBe('দাম কত?');
        expect(Conversation::query()->where('channel_id', $channel->id)->count())->toBe(1);
    });
    expect(WebhookEvent::query()->withoutGlobalScopes()->first()->workspace_id)->toBe($channel->workspace_id);
    Bus::assertDispatched(GenerateAiReply::class);
    Event::assertDispatched(MessageCreated::class);
});

it('pauses the AI when the page replies from another inbox (echo)', function (): void {
    $channel = pageChannel();
    metaPost($this, messengerText('m.in'))->assertOk();

    metaPost($this, ['object' => 'page', 'entry' => [['id' => 'PAGE1', 'time' => 1765400001000, 'messaging' => [[
        'sender' => ['id' => 'PAGE1'], 'recipient' => ['id' => 'PSID1'], 'timestamp' => 1765400001000,
        'message' => ['mid' => 'm.echo', 'text' => 'জি আপু, ১২০০ টাকা', 'is_echo' => true],
    ]]]]])->assertOk();

    CurrentWorkspace::runAs((string) $channel->workspace_id, function (): void {
        $c = Conversation::query()->firstOrFail();
        expect($c->ai_mode)->toBe(AiMode::Human);
        expect(Message::query()->where('external_id', 'm.echo')->value('direction'))->toBe(MessageDirection::Outbound);
    });
});

it('fires the order confirmation postback', function (): void {
    Event::fake([OrderConfirmationPostback::class]);
    pageChannel();
    metaPost($this, ['object' => 'page', 'entry' => [['id' => 'PAGE1', 'time' => 1765400000000, 'messaging' => [[
        'sender' => ['id' => 'PSID1'], 'recipient' => ['id' => 'PAGE1'], 'timestamp' => 1765400000000,
        'postback' => ['mid' => 'm.pb', 'title' => 'কনফার্ম', 'payload' => 'ORDER_CONFIRM:019b0d6e-1111-7000-8000-000000000001'],
    ]]]]])->assertOk();

    Event::assertDispatched(OrderConfirmationPostback::class, fn ($e) => $e->orderId === '019b0d6e-1111-7000-8000-000000000001');
});

it('keeps WhatsApp delivery statuses monotonic', function (): void {
    $ws = Workspace::factory()->create();
    $channel = CurrentWorkspace::runAs($ws, fn () => Channel::factory()->whatsapp()->create(['external_id' => 'PHONE1', 'external_parent_id' => 'WABA1']));
    $message = CurrentWorkspace::runAs($ws, function () use ($channel) {
        $c = Conversation::factory()->create(['channel_id' => $channel->id]);

        return Message::factory()->create(['conversation_id' => $c->id, 'direction' => MessageDirection::Outbound, 'external_id' => 'wamid.X', 'delivery_status' => DeliveryStatus::Sent]);
    });
    $status = fn (string $s, int $ts) => ['object' => 'whatsapp_business_account', 'entry' => [['id' => 'WABA1', 'changes' => [['field' => 'messages', 'value' => [
        'messaging_product' => 'whatsapp', 'metadata' => ['phone_number_id' => 'PHONE1', 'display_phone_number' => '8801711000000'],
        'statuses' => [['id' => 'wamid.X', 'status' => $s, 'timestamp' => (string) $ts, 'recipient_id' => '8801711000001']],
    ]]]]]];

    metaPost($this, $status('read', 1765400010))->assertOk();
    metaPost($this, $status('delivered', 1765400005))->assertOk();

    expect(CurrentWorkspace::runAs($ws, fn () => $message->fresh()->delivery_status))->toBe(DeliveryStatus::Read);
});

it('records facebook comments', function (): void {
    $ws = Workspace::factory()->create();
    CurrentWorkspace::runAs($ws, fn () => Channel::factory()->type(ChannelType::FbComments)->create(['external_id' => 'PAGE1']));

    metaPost($this, ['object' => 'page', 'entry' => [['id' => 'PAGE1', 'time' => 1765400000, 'changes' => [['field' => 'feed', 'value' => [
        'item' => 'comment', 'verb' => 'add', 'comment_id' => 'POST1_C1', 'post_id' => 'PAGE1_POST1', 'parent_id' => 'PAGE1_POST1',
        'from' => ['id' => 'U1', 'name' => 'Nusrat'], 'message' => 'price?', 'created_time' => 1765400000,
    ]]]]]])->assertOk();

    expect(CurrentWorkspace::runAs($ws, fn () => Comment::query()->where('external_id', 'POST1_C1')->value('text')))->toBe('price?');
});

it('applies template status webhooks', function (): void {
    $ws = Workspace::factory()->create();
    $template = CurrentWorkspace::runAs($ws, function () {
        $ch = Channel::factory()->whatsapp()->create(['external_id' => 'PHONE1', 'external_parent_id' => 'WABA1']);

        return WhatsappTemplate::query()->create([
            'channel_id' => $ch->id, 'waba_id' => 'WABA1', 'meta_template_id' => 'T1', 'name' => 'order_update', 'language' => 'bn',
            'category' => 'UTILITY', 'status' => WaTemplateStatus::Pending, 'quality_rating' => 'UNKNOWN',
            'components' => ['header' => null, 'body' => ['text' => 'hi', 'examples' => []], 'footer' => null, 'buttons' => [], 'unsupported' => []],
        ]);
    });

    metaPost($this, ['object' => 'whatsapp_business_account', 'entry' => [['id' => 'WABA1', 'time' => 1765400000, 'changes' => [['field' => 'message_template_status_update', 'value' => [
        'event' => 'REJECTED', 'message_template_id' => 'T1', 'message_template_name' => 'order_update', 'message_template_language' => 'bn', 'reason' => 'INVALID_FORMAT',
    ]]]]]])->assertOk();

    $fresh = CurrentWorkspace::runAs($ws, fn () => $template->fresh());
    expect($fresh->status)->toBe(WaTemplateStatus::Rejected)->and($fresh->rejected_reason)->toBe('INVALID_FORMAT');
});

it('handles the data deletion callback with a signed request', function (): void {
    $payload = rtrim(strtr(base64_encode(json_encode(['algorithm' => 'HMAC-SHA256', 'user_id' => '999', 'issued_at' => time()])), '+/', '-_'), '=');
    $sig = rtrim(strtr(base64_encode(hash_hmac('sha256', $payload, 'secret-current', true)), '+/', '-_'), '=');

    $this->post('/meta/data-deletion', ['signed_request' => $sig.'.'.$payload])
        ->assertOk()->assertJsonStructure(['url', 'confirmation_code']);
    $this->post('/meta/data-deletion', ['signed_request' => 'bad.'.$payload])->assertStatus(400);
});
