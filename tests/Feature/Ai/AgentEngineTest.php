<?php

declare(strict_types=1);

use App\Actions\Ai\EnsureAiSettings;
use App\Actions\Ai\PersistAiTurn;
use App\Actions\Ai\RunPlaybooksForComment;
use App\Actions\Ai\RunPlaybooksForMessage;
use App\Enums\AiMode;
use App\Enums\AiProvider;
use App\Enums\DeliveryStatus;
use App\Enums\MediaKind;
use App\Enums\MediaStatus;
use App\Enums\MessageDirection;
use App\Enums\PlaybookKey;
use App\Enums\SenderType;
use App\Jobs\Ai\GenerateAiReply;
use App\Jobs\Ai\TranscribeVoiceNote;
use App\Jobs\Channels\HideComment;
use App\Jobs\Channels\ReplyToComment;
use App\Jobs\Channels\SendOutboundMessage;
use App\Models\AiUsageEvent;
use App\Models\Comment;
use App\Models\Conversation;
use App\Models\MediaAsset;
use App\Models\Message;
use App\Models\Playbook;
use App\Models\PlaybookRun;
use App\Models\ProductVariant;
use App\Models\Workspace;
use App\Services\Ai\AiGateway;
use App\Services\Ai\Engine\AgentEngine;
use App\Services\Ai\Engine\Escalation;
use App\Services\Ai\Engine\PlaybookConfig;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\Bus;
use Laravel\Ai\Responses\Data\ToolCall;
use Laravel\Ai\StructuredAnonymousAgent;
use Laravel\Ai\Transcription;

beforeEach(function (): void {
    config([
        'ai-models.order' => ['openai', 'anthropic', 'gemini', 'xai'],
        'ai.providers.openai.key' => 'sk-test',
        'ai.providers.anthropic.key' => 'sk-ant-test',
        'ai.providers.gemini.key' => 'gm-test',
        'ai.providers.xai.key' => 'xai-test',
        'ai-models.embeddings.order' => [],
        'ai-engine.debounce_seconds' => 0,
    ]);
    $this->workspace = Workspace::factory()->create();
    CurrentWorkspace::set($this->workspace);
    $this->settings = app(EnsureAiSettings::class)->handle();
    $this->settings->forceFill(['disclosure_enabled' => false])->save();
});

/** A structured model reply in the engine's output schema. */
function aiReply(string $reply, float $confidence = 0.9, array $extra = []): array
{
    return array_merge([
        'reply' => $reply, 'confidence' => $confidence, 'needs_human' => false, 'reason' => '',
        'product_ids' => [], 'quick_replies' => [], 'intent' => 'product_question',
    ], $extra);
}

function runEngine(string $customer, array $input = []): array
{
    return app(AgentEngine::class)->run(test()->settings->fresh(), array_merge([
        'history' => [['role' => 'customer', 'text' => $customer]],
        'channel' => 'messenger',
        'mode' => 'test_lab',
    ], $input));
}

function panjabi(int $priceMinor = 185_000, int $stock = 4): ProductVariant
{
    return ProductVariant::factory()->create(['title' => 'XL', 'price_minor' => $priceMinor, 'stock_qty' => $stock, 'track_stock' => true])
        ->load('product');
}

it('answers with tool data: searches the catalog, verifies the price and reports provider + tokens', function (): void {
    $v = panjabi();
    $v->product->forceFill(['name' => 'Cotton Panjabi Off White'])->save();
    StructuredAnonymousAgent::fake([
        new ToolCall('call_1', 'search_products', ['query' => 'panjabi']),
        aiReply('Ji, Cotton Panjabi XL stock e ache. Dam ৳1,850.'),
    ]);

    $r = runEngine('ei off white panjabi ta XL ache? dam koto?');

    expect($r['status'])->toBe('reply')
        ->and($r['reply']['text'])->toContain('৳1,850')
        ->and($r['debug']['provider'])->toBe('openai')
        ->and($r['debug']['verifier']['passed'])->toBeTrue()
        ->and(collect($r['debug']['tool_calls'])->pluck('name')->all())->toContain('search_products')
        ->and($r['debug']['register'])->toBe('banglish');
});

it('blocks a hallucinated price, regenerates once and hands over when it is still wrong', function (): void {
    panjabi();
    StructuredAnonymousAgent::fake(fn () => aiReply('Dam matro ৳999!'));

    $r = runEngine('panjabi dam koto?');

    expect($r['status'])->toBe('handoff')
        ->and($r['handoff']['reason'])->toBe('verifier_failed')
        ->and($r['debug']['verifier']['passed'])->toBeFalse()
        ->and($r['debug']['blocked_draft']['reply'])->toContain('999')
        ->and($r['debug']['regenerated'])->toBeTrue()
        ->and($r['reply']['text'])->not->toContain('999');
});

it('falls back OpenAI → Claude → Gemini → Grok', function (string $answering, array $down): void {
    StructuredAnonymousAgent::fake(function ($prompt, $attachments, $provider) use ($down) {
        if (in_array($provider->name(), $down, true)) {
            throw new RuntimeException("{$provider->name()} down");
        }

        return aiReply('Ji, bolun ki jante chan?', 0.95);
    });

    $r = runEngine('hello');

    expect($r['status'])->toBe('reply')
        ->and($r['debug']['provider'])->toBe($answering)
        ->and(AiUsageEvent::query()->where('success', false)->count())->toBe(count($down));
})->with([
    'openai answers' => ['openai', []],
    'claude after openai' => ['anthropic', ['openai']],
    'gemini after openai + claude' => ['gemini', ['openai', 'anthropic']],
    'grok after the other three' => ['xai', ['openai', 'anthropic', 'gemini']],
]);

it('hands over with ai_unavailable and a polite message when every provider fails', function (): void {
    StructuredAnonymousAgent::fake(fn () => throw new RuntimeException('all down'));

    $r = runEngine('dam koto?');

    expect($r['status'])->toBe('handoff')
        ->and($r['handoff']['reason'])->toBe('ai_unavailable')
        ->and($r['reply']['text'])->not->toBe('');
});

it('pins the provider chosen in the test lab (no fallback)', function (): void {
    StructuredAnonymousAgent::fake(fn ($p, $a, $provider) => $provider->name() === 'gemini' ? aiReply('Gemini here') : throw new RuntimeException('wrong provider'));

    $r = runEngine('hi', ['provider' => AiProvider::Gemini]);

    expect($r['debug']['provider'])->toBe('gemini');
});

it('escalates explicit human requests without calling a model', function (): void {
    StructuredAnonymousAgent::fake(fn () => throw new RuntimeException('should not be called'));

    $r = runEngine('ami manusher sathe kotha bolbo');

    expect($r['status'])->toBe('handoff')
        ->and($r['handoff']['reason'])->toBe('explicit_human_request')
        ->and(AiUsageEvent::query()->where('purpose', '!=', 'summarize')->count())->toBe(0);
});

it('escalates on low confidence and angry customers', function (): void {
    StructuredAnonymousAgent::fake(fn () => aiReply('Hmm, ami nishchit na.', 0.2));
    expect(runEngine('ei fabric ki japan theke import kora?')['handoff']['reason'] ?? null)->toBe('low_confidence');

    expect(runEngine('ফালতু সার্ভিস!!! মেজাজ খারাপ')['handoff']['reason'])->toBe('angry_customer');
});

it('mirrors the customer register in the prompt language decision', function (string $text, string $register): void {
    StructuredAnonymousAgent::fake(fn () => aiReply('ok'));

    expect(runEngine($text)['debug']['register'])->toBe($register);
})->with([
    ['ডেলিভারি চার্জ কত?', 'bn'],
    ['delivery charge koto?', 'banglish'],
    ['What is the delivery charge?', 'en'],
]);

it('prepends the AI disclosure on the first AI reply only', function (): void {
    $this->settings->forceFill(['disclosure_enabled' => true, 'disclosure_text' => 'আমি AI সহকারী।'])->save();
    StructuredAnonymousAgent::fake(fn () => aiReply('Ji bolun.'));

    expect(runEngine('hi', ['is_first_ai_reply' => true])['reply']['text'])->toStartWith('আমি AI সহকারী।')
        ->and(runEngine('hi', ['is_first_ai_reply' => false])['reply']['text'])->not->toContain('AI সহকারী');
});

// --- GenerateAiReply job ------------------------------------------------------------------------------------------

function inbound(Conversation $c, string $text, array $attrs = []): Message
{
    return Message::factory()->create(array_merge([
        'conversation_id' => $c->id, 'text' => $text, 'content' => ['type' => 'text', 'text' => $text], 'created_at' => now(),
    ], $attrs));
}

it('persists an AI reply and hands it to the send pipeline', function (): void {
    Bus::fake([SendOutboundMessage::class]);
    StructuredAnonymousAgent::fake(fn () => aiReply('Ji, apnake ki bhabe sahajjo korte pari?'));
    $c = Conversation::factory()->create();
    $m = inbound($c, 'hello');

    $status = (new GenerateAiReply($c->id, $m->id))->handle(app(AgentEngine::class), app(PersistAiTurn::class), app(EnsureAiSettings::class), app(RunPlaybooksForMessage::class));

    $reply = Message::query()->where('direction', MessageDirection::Outbound)->sole();
    expect($status)->toBe('replied')
        ->and($reply->sender_type)->toBe(SenderType::Ai)
        ->and($reply->delivery_status)->toBe(DeliveryStatus::Queued)
        ->and($reply->idempotency_key)->toBe('ai:'.$m->id)
        ->and($reply->ai_meta['provider'])->toBe('openai')
        ->and($reply->ai_meta)->toHaveKeys(['intent', 'unanswered', 'sources'])
        ->and($reply->ai_meta['intent'])->toBeIn(AgentEngine::INTENTS);
    Bus::assertDispatched(SendOutboundMessage::class, fn ($job) => $job->messageId === $reply->id);
});

function runJob(Conversation $c, Message $m): string
{
    return (new GenerateAiReply($c->id, $m->id))->handle(app(AgentEngine::class), app(PersistAiTurn::class), app(EnsureAiSettings::class), app(RunPlaybooksForMessage::class));
}

it('respects human mode, the 24h window, superseded triggers and the AI switch', function (): void {
    Bus::fake([SendOutboundMessage::class]);
    StructuredAnonymousAgent::fake(fn () => aiReply('ok'));

    $human = Conversation::factory()->human()->create();
    expect(runJob($human, inbound($human, 'hi')))->toBe('skipped:human_mode');

    $old = Conversation::factory()->create(['last_customer_message_at' => now()->subHours(30)]);
    expect(runJob($old, inbound($old, 'hi', ['created_at' => now()->subHours(30)])))->toBe('skipped:window_closed');

    $burst = Conversation::factory()->create();
    $first = inbound($burst, 'hi', ['created_at' => now()->subSeconds(5)]);
    inbound($burst, 'dam koto?');
    expect(runJob($burst, $first))->toBe('skipped:superseded');

    $this->settings->forceFill(['enabled' => false])->save();
    $off = Conversation::factory()->create();
    expect(runJob($off, inbound($off, 'hi')))->toBe('skipped:ai_disabled');

    Bus::assertNotDispatched(SendOutboundMessage::class);
});

it('hands the conversation over with ai_unavailable when every provider fails', function (): void {
    Bus::fake([SendOutboundMessage::class]);
    StructuredAnonymousAgent::fake(fn () => throw new RuntimeException('down'));
    $c = Conversation::factory()->create();

    $status = runJob($c, inbound($c, 'dam koto?'));

    $c->refresh();
    expect($status)->toContain('handed_off')
        ->and($c->ai_mode)->toBe(AiMode::Human)
        ->and($c->handoff_reason)->toBe('ai_unavailable');
});

it('sends the welcome playbook on a new customer\'s first message', function (): void {
    Bus::fake([SendOutboundMessage::class]);
    StructuredAnonymousAgent::fake(fn () => aiReply('ok'));
    Playbook::query()->create(['key' => PlaybookKey::Welcome->value, 'enabled' => true, 'config' => PlaybookConfig::normalize(PlaybookKey::Welcome, [
        'message' => 'Assalamu alaikum! Swagotom.', 'quick_replies' => [['title' => 'Order']], 'ai_continues' => false,
    ])]);
    $c = Conversation::factory()->create();

    runJob($c, inbound($c, 'hi'));

    $welcome = Message::query()->where('origin', 'playbook')->sole();
    expect($welcome->text)->toContain('Swagotom')
        ->and(PlaybookRun::query()->where('playbook_key', 'welcome')->where('status', 'done')->count())->toBe(1);
});

it('runs the comment playbook: public reply + DM, once per comment', function (): void {
    Bus::fake([ReplyToComment::class, HideComment::class]);
    Playbook::query()->create(['key' => PlaybookKey::CommentReplyDm->value, 'enabled' => true, 'config' => PlaybookConfig::normalize(PlaybookKey::CommentReplyDm, [
        'trigger' => 'keywords', 'keywords' => ['dam'], 'public_replies' => ['Inbox e dilam!'], 'private_message' => 'Details: ...',
        'ai_public_reply' => false, 'ai_private_reply' => false, 'hide_comment' => true,
    ])]);
    $c = Conversation::factory()->create();
    $comment = Comment::query()->create([
        'channel_id' => $c->channel_id, 'channel_type' => 'messenger', 'post_external_id' => 'p1', 'external_id' => 'c1',
        'author_external_id' => 'u1', 'author_name' => 'Rina', 'text' => 'dam koto?', 'is_own' => false, 'commented_at' => now(),
    ]);
    $action = app(RunPlaybooksForComment::class);

    expect($action->handle($comment))->toBe('done')
        ->and($action->handle($comment->fresh()))->toBe('skipped:duplicate');
    Bus::assertDispatchedTimes(ReplyToComment::class, 2);
    Bus::assertDispatched(HideComment::class);
    expect($comment->fresh()->public_reply_text)->toBe('Inbox e dilam!');
});

it('transcribes a Bangla voice note, stores the transcript and triggers the AI reply', function (): void {
    Bus::fake([GenerateAiReply::class]);
    Transcription::fake(['আমার অর্ডারটা কবে পাব?']);
    Storage::fake('public');
    Storage::disk('public')->put('voice/v1.ogg', 'audio-bytes');
    $c = Conversation::factory()->create();
    $asset = MediaAsset::query()->create([
        'kind' => MediaKind::Audio, 'purpose' => 'message_attachment', 'disk' => 'public', 'bucket' => 'public',
        'storage_key' => 'voice/v1.ogg', 'mime_type' => 'audio/ogg', 'status' => MediaStatus::Ready,
    ]);
    $m = inbound($c, '', ['content' => ['type' => 'media', 'text' => '', 'attachments' => [['kind' => 'audio', 'media_asset_id' => $asset->id, 'mime_type' => 'audio/ogg']]]]);

    (new TranscribeVoiceNote($m->id))->handle(app(AiGateway::class));

    $m->refresh();
    expect($m->text)->toContain('অর্ডারটা')
        ->and($m->content['attachments'][0]['transcript'])->toBe('আমার অর্ডারটা কবে পাব?');
    Bus::assertDispatched(GenerateAiReply::class);
});

it('never runs the comment → DM playbook on TikTok comments', function (): void {
    Bus::fake([ReplyToComment::class, HideComment::class]);
    Playbook::query()->create(['key' => PlaybookKey::CommentReplyDm->value, 'enabled' => true, 'config' => PlaybookConfig::normalize(PlaybookKey::CommentReplyDm, [
        'trigger' => 'any', 'public_replies' => ['Inbox e dilam!'], 'private_message' => 'Details', 'channels' => ['fb_comments', 'instagram'],
    ])]);
    $c = Conversation::factory()->create();
    $comment = Comment::query()->create([
        'channel_id' => $c->channel_id, 'channel_type' => 'tiktok', 'post_external_id' => 'v1', 'external_id' => 'tt1',
        'author_external_id' => 'u1', 'author_name' => 'Rina', 'text' => 'dam koto?', 'is_own' => false, 'commented_at' => now(),
    ]);

    expect(app(RunPlaybooksForComment::class)->handle($comment))->toBe('skipped:channel');
    Bus::assertNotDispatched(ReplyToComment::class);
    expect(PlaybookRun::query()->count())->toBe(0);
});

it('stores handoff categories shared with analytics', function (string $customer, string $category): void {
    Bus::fake([SendOutboundMessage::class]);
    StructuredAnonymousAgent::fake(fn () => aiReply('ok'));
    $c = Conversation::factory()->create();

    runJob($c, inbound($c, $customer));

    expect($c->refresh()->handoff_reason)->toBe($category)
        ->and(Escalation::CATEGORIES)->toContain($category);
})->with([
    ['ami manusher sathe kotha bolbo', 'customer_request'],
    ['ফালতু সার্ভিস!!! মেজাজ খারাপ', 'angry_customer'],
    ['refund chai, product ta damaged', 'policy'],
]);
