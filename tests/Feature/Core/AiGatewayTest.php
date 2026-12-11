<?php

declare(strict_types=1);

use App\Enums\AiProvider;
use App\Enums\ModelTier;
use App\Models\AiSetting;
use App\Models\AiUsageEvent;
use App\Models\ModelPrice;
use App\Models\UsageCounter;
use App\Models\Workspace;
use App\Services\Ai\AiCallContext;
use App\Services\Ai\AiGateway;
use App\Services\Ai\AiUnavailable;
use App\Services\Ai\AiUsage;
use App\Services\Ai\CostEstimator;
use App\Support\Tenancy\CurrentWorkspace;
use Laravel\Ai\AnonymousAgent;
use Laravel\Ai\Embeddings;
use Laravel\Ai\Exceptions\RateLimitedException;
use Laravel\Ai\Responses\Data\Meta;
use Laravel\Ai\Responses\Data\TextUsage;
use Laravel\Ai\Responses\TextResponse;
use Laravel\Ai\StructuredAnonymousAgent;
use Laravel\Ai\Transcription;

beforeEach(function (): void {
    config([
        'ai-models.order' => ['openai', 'anthropic', 'gemini', 'xai'],
        'ai.providers.openai.key' => 'sk-test',
        'ai.providers.anthropic.key' => 'sk-ant-test',
        'ai.providers.gemini.key' => null,
        'ai.providers.xai.key' => 'xai-test',
    ]);

    $this->workspace = Workspace::factory()->create();
    CurrentWorkspace::set($this->workspace);
    $this->ai = app(AiGateway::class);
});

function usageResponse(string $text, string $provider, string $model, int $in = 1000, int $out = 200): TextResponse
{
    return new TextResponse($text, new TextUsage($in, $out), new Meta($provider, $model));
}

it('uses the first configured provider and the tier model', function (): void {
    AnonymousAgent::fake(fn (string $prompt, $attachments, $provider, string $model) => usageResponse("hi from {$model}", $provider->name(), $model));

    $result = $this->ai->text('Hello', system: 'Be brief', tier: ModelTier::Small, purpose: 'classify');

    expect($result->provider)->toBe(AiProvider::Openai)
        ->and($result->model)->toBe(config('ai-models.providers.openai.tiers.small'))
        ->and($result->text)->toBe('hi from '.config('ai-models.providers.openai.tiers.small'))
        ->and($result->usage->inputTokens)->toBe(1000);

    $event = AiUsageEvent::query()->sole();
    expect($event->workspace_id)->toBe($this->workspace->id)
        ->and($event->purpose)->toBe('classify')
        ->and($event->operation)->toBe('text')
        ->and($event->success)->toBeTrue()
        ->and($event->input_tokens)->toBe(1000)
        ->and($event->output_tokens)->toBe(200);
});

it('falls back to the next provider when one fails and records both attempts', function (): void {
    AnonymousAgent::fake(function (string $prompt, $attachments, $provider, string $model) {
        if ($provider->name() === 'openai') {
            throw new RateLimitedException('OpenAI rate limited');
        }

        return usageResponse('from claude', $provider->name(), $model);
    });

    $result = $this->ai->text('দাম কত?', context: new AiCallContext(conversationId: (string) str()->uuid7(), isReply: true));

    expect($result->provider)->toBe(AiProvider::Anthropic)
        ->and($result->model)->toBe('claude-sonnet-5-5')
        ->and($result->failovers)->toHaveKey('openai');

    $events = AiUsageEvent::query()->orderBy('created_at')->get();
    expect($events)->toHaveCount(2)
        ->and($events->firstWhere('provider', 'openai')->success)->toBeFalse()
        ->and($events->firstWhere('provider', 'anthropic')->success)->toBeTrue()
        ->and($events->firstWhere('provider', 'anthropic')->is_reply)->toBeTrue()
        ->and($events->firstWhere('provider', 'anthropic')->cost_usd_micros)->toBe(4000); // 1000*2 + 200*10 micro-USD

    expect(UsageCounter::query()->where('metric', 'ai_replies')->value('value'))->toBe(1);
});

it('skips providers without a key and puts the workspace provider first', function (): void {
    AiSetting::query()->create(['business_name' => 'Demo', 'disclosure_text' => 'AI', 'provider' => AiProvider::Xai]);
    AnonymousAgent::fake(fn ($p, $a, $provider, $model) => usageResponse('ok', $provider->name(), $model));

    expect($this->ai->textProviders())->toBe([AiProvider::Xai, AiProvider::Openai, AiProvider::Anthropic])
        ->and($this->ai->text('x')->provider)->toBe(AiProvider::Xai);
});

it('throws AiUnavailable when every provider fails', function (): void {
    AnonymousAgent::fake(fn () => throw new RuntimeException('down'));

    expect(fn () => $this->ai->text('x'))->toThrow(AiUnavailable::class);
    expect(AiUsageEvent::query()->where('success', false)->count())->toBe(3);
});

it('throws AiUnavailable when no provider is configured', function (): void {
    config(['ai.providers.openai.key' => null, 'ai.providers.anthropic.key' => null, 'ai.providers.xai.key' => null]);

    expect(fn () => $this->ai->text('x'))->toThrow(AiUnavailable::class, 'No AI provider is configured');
});

it('pins a provider and model through the context', function (): void {
    AnonymousAgent::fake(fn ($p, $a, $provider, $model) => usageResponse('ok', $provider->name(), $model));

    $result = $this->ai->text('x', context: new AiCallContext(provider: AiProvider::Anthropic, model: 'claude-haiku-5-5'));

    expect($result->provider)->toBe(AiProvider::Anthropic)->and($result->model)->toBe('claude-haiku-5-5');
});

it('passes message history and returns structured output', function (): void {
    StructuredAnonymousAgent::fake([['intent' => 'order', 'phone' => '01712345678']]);

    $result = $this->ai->structured(
        [['role' => 'user', 'content' => 'আমি অর্ডার করতে চাই'], ['role' => 'assistant', 'content' => 'নম্বর দিন'], ['role' => 'user', 'content' => '01712345678']],
        fn ($schema) => ['intent' => $schema->string()->required(), 'phone' => $schema->string()],
        purpose: 'extract',
    );

    expect($result->structured)->toBe(['intent' => 'order', 'phone' => '01712345678']);
    StructuredAnonymousAgent::assertPrompted('01712345678');
});

it('embeds texts with the embedding provider', function (): void {
    Embeddings::fake();

    $result = $this->ai->embed(['লাল শাড়ি', 'নীল পাঞ্জাবি']);

    expect($result->vectors)->toHaveCount(2)
        ->and($result->first())->toHaveCount(1536)
        ->and($result->provider)->toBe(AiProvider::Openai)
        ->and($result->model)->toBe('text-embedding-3-small');
    expect(AiUsageEvent::query()->sole()->operation)->toBe('embed');
});

it('transcribes audio', function (): void {
    Transcription::fake(['আমি একটা শাড়ি চাই']);
    $path = tempnam(sys_get_temp_dir(), 'voice').'.ogg';
    file_put_contents($path, 'fake-audio');

    $result = $this->ai->transcribe($path, language: 'bn');

    expect($result->text)->toBe('আমি একটা শাড়ি চাই')->and($result->provider)->toBe(AiProvider::Openai);
    @unlink($path);
});

it('estimates cost from model_prices before the config table', function (): void {
    $estimator = new CostEstimator;
    expect($estimator->estimate('anthropic', 'claude-haiku-5-5', new AiUsage(1_000_000, 1_000_000)))->toBe(600_000);

    ModelPrice::query()->create(['provider' => 'openai', 'model' => 'custom', 'input_per_mtok_usd_micros' => 1_000_000, 'output_per_mtok_usd_micros' => 2_000_000, 'effective_from' => now()->subDay()]);
    expect((new CostEstimator)->estimate('openai', 'custom', new AiUsage(500_000, 500_000)))->toBe(1_500_000)
        ->and((new CostEstimator)->estimate('openai', 'unknown-model', new AiUsage(10, 10)))->toBe(0);
});
