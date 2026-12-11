<?php

declare(strict_types=1);

namespace App\Services\Ai;

use App\Enums\AiProvider;
use App\Enums\ModelTier;
use App\Models\AiSetting;
use App\Support\Tenancy\CurrentWorkspace;
use Closure;
use Illuminate\Contracts\JsonSchema\JsonSchema;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Log;
use InvalidArgumentException;
use Laravel\Ai\AnonymousAgent;
use Laravel\Ai\Contracts\Files\TranscribableAudio;
use Laravel\Ai\Contracts\Tool;
use Laravel\Ai\Embeddings;
use Laravel\Ai\Messages\AssistantMessage;
use Laravel\Ai\Messages\Message;
use Laravel\Ai\Messages\UserMessage;
use Laravel\Ai\Responses\AgentResponse;
use Laravel\Ai\Responses\StructuredAgentResponse;
use Laravel\Ai\StructuredAnonymousAgent;
use Laravel\Ai\Transcription;
use Throwable;

/**
 * The single entry point for AI calls (wraps laravel/ai).
 *
 * Provider order: the pinned provider (AiCallContext) or the workspace's `ai_settings.provider`, then
 * config('ai-models.order') (AI_PROVIDER_ORDER). Providers without an API key are skipped; on any error the
 * next provider is tried; if none works AiUnavailable is thrown. Every attempt writes an `ai_usage_events` row.
 *
 *     $ai = app(AiGateway::class);
 *     $r  = $ai->text('Hi', system: 'You are …', tier: ModelTier::Small, purpose: 'classify');
 *     $r  = $ai->text([['role' => 'user', 'content' => 'দাম কত?'], ['role' => 'assistant', 'content' => '…'], ['role' => 'user', 'content' => 'M সাইজ?']], system: $persona, tools: [$tool], purpose: 'reply', context: new AiCallContext(conversationId: $id, isReply: true));
 *     $s  = $ai->structured('Extract the order', fn ($schema) => ['phone' => $schema->string()->required()], purpose: 'extract');
 *     $e  = $ai->embed(['text one', 'text two']);      // AiEmbeddings: vectors (1536 dims) + model
 *     $t  = $ai->transcribe($absolutePathOrUpload, language: 'bn');
 */
class AiGateway
{
    public function __construct(
        private readonly CostEstimator $costs,
        private readonly UsageRecorder $recorder,
    ) {}

    /**
     * Generate text (optionally with tools).
     *
     * @param  string|list<Message|array{role: string, content: string}>  $prompt  a prompt, or a message list ending with the user turn
     * @param  iterable<Tool>  $tools
     */
    public function text(
        string|array $prompt,
        ?string $system = null,
        iterable $tools = [],
        ModelTier|string $tier = ModelTier::Standard,
        string $purpose = 'reply',
        ?AiCallContext $context = null,
    ): AiResult {
        [$text, $history] = $this->splitMessages($prompt);

        return $this->runText('text', $purpose, $tier, $context, fn (): AnonymousAgent => new AnonymousAgent($system ?? '', $history, $tools), $text);
    }

    /**
     * Generate JSON matching a schema: `fn (JsonSchema $schema) => ['field' => $schema->string()->required(), …]`.
     * The decoded object is in AiResult::$structured.
     *
     * @param  string|list<Message|array{role: string, content: string}>  $prompt
     * @param  Closure(JsonSchema): array<string, mixed>  $schema
     * @param  iterable<Tool>  $tools
     */
    public function structured(
        string|array $prompt,
        Closure $schema,
        ?string $system = null,
        iterable $tools = [],
        ModelTier|string $tier = ModelTier::Standard,
        string $purpose = 'extract',
        ?AiCallContext $context = null,
    ): AiResult {
        [$text, $history] = $this->splitMessages($prompt);

        return $this->runText('structured', $purpose, $tier, $context, fn (): StructuredAnonymousAgent => new StructuredAnonymousAgent($system ?? '', $history, $tools, $schema), $text);
    }

    /**
     * Embed texts (1536 dimensions). Falls back between embedding providers; vectors from different models
     * are not comparable, so persist AiEmbeddings::$model with them.
     *
     * @param  string|list<string>  $texts
     */
    public function embed(string|array $texts, string $purpose = 'embed', ?AiCallContext $context = null): AiEmbeddings
    {
        $texts = is_string($texts) ? [$texts] : $texts;
        $dimensions = (int) config('ai-models.embeddings.dimensions', 1536);
        $providers = $this->resolveProviders(array_values(config()->array('ai-models.embeddings.order', [])), $context, 'embedding');

        $failures = [];
        $last = null;

        foreach ($providers as $provider) {
            $model = $context->model ?? (string) config("ai-models.providers.{$provider->value}.embedding");
            $started = hrtime(true);

            try {
                $response = Embeddings::for($texts)->dimensions($dimensions)->timeout($this->timeout($context))->generate($provider->value, $model);
            } catch (Throwable $e) {
                $this->recordFailure('embed', $purpose, $provider, $model, $started, $context, $e);
                $failures[$provider->value] = $e->getMessage();
                $last = $e;

                continue;
            }

            $usage = new AiUsage(inputTokens: $response->usage->inputTokens);
            $cost = $this->costs->estimate($provider->value, $model, $usage);
            $this->recorder->record('embed', $purpose, $provider, $model, $usage, $cost, $this->elapsed($started), $context);

            /** @var list<list<float>> $vectors */
            $vectors = array_values($response->embeddings);

            return new AiEmbeddings($vectors, $provider, $response->meta->model ?? $model, $dimensions, $usage, $cost);
        }

        throw $this->unavailable('embed', $providers, $failures, $last);
    }

    /**
     * Transcribe audio (voice notes). Accepts an absolute file path, an UploadedFile or a TranscribableAudio.
     */
    public function transcribe(
        string|UploadedFile|TranscribableAudio $audio,
        ?string $language = null,
        string $purpose = 'transcribe',
        ?AiCallContext $context = null,
    ): AiTranscript {
        $providers = $this->resolveProviders(array_values(config()->array('ai-models.transcription.order', [])), $context, 'transcription');

        $failures = [];
        $last = null;

        foreach ($providers as $provider) {
            $model = $context->model ?? (string) config("ai-models.providers.{$provider->value}.transcription");
            $started = hrtime(true);

            try {
                $pending = match (true) {
                    $audio instanceof UploadedFile => Transcription::fromUpload($audio),
                    is_string($audio) => Transcription::fromPath($audio),
                    default => Transcription::of($audio),
                };

                if ($language !== null) {
                    $pending->language($language);
                }

                $response = $pending->timeout($this->timeout($context))->generate($provider->value, $model);
            } catch (Throwable $e) {
                $this->recordFailure('transcribe', $purpose, $provider, $model, $started, $context, $e);
                $failures[$provider->value] = $e->getMessage();
                $last = $e;

                continue;
            }

            $usage = new AiUsage(
                inputTokens: $response->usage->inputTokens,
                outputTokens: $response->usage->outputTokens,
                audioSeconds: (int) ceil($response->usage->audioSeconds ?? 0),
            );
            $cost = $this->costs->estimate($provider->value, $model, $usage);
            $this->recorder->record('transcribe', $purpose, $provider, $model, $usage, $cost, $this->elapsed($started), $context);

            return new AiTranscript($response->text, $provider, $response->meta->model ?? $model, $usage, $cost);
        }

        throw $this->unavailable('transcribe', $providers, $failures, $last);
    }

    /**
     * Text providers in fallback order for the workspace (only those with an API key).
     *
     * @return list<AiProvider>
     */
    public function textProviders(?AiCallContext $context = null): array
    {
        return $this->resolveProviders(array_values(config()->array('ai-models.order', [])), $context, 'tiers');
    }

    /**
     * The model id for a provider and tier.
     */
    public function modelFor(AiProvider $provider, ModelTier|string $tier): string
    {
        $tier = $tier instanceof ModelTier ? $tier->value : $tier;

        return (string) (config("ai-models.providers.{$provider->value}.tiers.{$tier}")
            ?? config("ai-models.providers.{$provider->value}.tiers.standard"));
    }

    /**
     * @param  Closure(): AnonymousAgent  $makeAgent
     */
    private function runText(string $operation, string $purpose, ModelTier|string $tier, ?AiCallContext $context, Closure $makeAgent, string $prompt): AiResult
    {
        $providers = $this->textProviders($context);
        $failures = [];
        $last = null;

        foreach ($providers as $index => $provider) {
            $model = ($index === 0 && $context?->model !== null) ? $context->model : $this->modelFor($provider, $tier);
            $started = hrtime(true);

            try {
                /** @var AgentResponse $response */
                $response = $makeAgent()->prompt($prompt, provider: $provider->value, model: $model, timeout: $this->timeout($context));
            } catch (Throwable $e) {
                $this->recordFailure($operation, $purpose, $provider, $model, $started, $context, $e);
                $failures[$provider->value] = $e->getMessage();
                $last = $e;

                continue;
            }

            $latency = $this->elapsed($started);
            $usage = new AiUsage(
                inputTokens: $response->usage->inputTokens,
                outputTokens: $response->usage->outputTokens,
                cachedInputTokens: (int) ($response->usage->cacheReadInputTokens ?? 0),
            );
            $model = $response->meta->model ?? $model;
            $cost = $this->costs->estimate($provider->value, $model, $usage);
            $this->recorder->record($operation, $purpose, $provider, $model, $usage, $cost, $latency, $context);

            return new AiResult(
                text: $response->text,
                structured: $response instanceof StructuredAgentResponse ? $response->toArray() : null,
                provider: $provider,
                model: $model,
                usage: $usage,
                costUsdMicros: $cost,
                latencyMs: $latency,
                toolCalls: $response->toolCalls,
                response: $response,
                failovers: $failures,
            );
        }

        throw $this->unavailable($operation, $providers, $failures, $last);
    }

    /**
     * @param  list<string>  $configured
     * @param  'tiers'|'embedding'|'transcription'  $capability
     * @return list<AiProvider>
     */
    private function resolveProviders(array $configured, ?AiCallContext $context, string $capability): array
    {
        if ($context?->provider !== null) {
            $candidates = [$context->provider->value];
        } else {
            $preferred = $capability === 'tiers' ? $this->workspaceProvider($context) : null;
            $candidates = array_values(array_unique(array_filter([$preferred?->value, ...$configured])));
        }

        $providers = [];
        foreach ($candidates as $name) {
            $provider = AiProvider::tryFrom((string) $name);

            if ($provider === null || blank(config("ai.providers.{$provider->value}.key"))) {
                continue;
            }

            if ($capability !== 'tiers' && blank(config("ai-models.providers.{$provider->value}.{$capability}"))) {
                continue;
            }

            $providers[] = $provider;
        }

        return $providers;
    }

    private function workspaceProvider(?AiCallContext $context): ?AiProvider
    {
        $workspaceId = $context->workspaceId ?? CurrentWorkspace::id();
        if ($workspaceId === null) {
            return null;
        }

        return AiSetting::query()->forWorkspace($workspaceId)->first(['id', 'workspace_id', 'provider'])?->provider;
    }

    /**
     * @param  string|list<Message|array{role: string, content: string}>  $prompt
     * @return array{0: string, 1: list<Message>}
     */
    private function splitMessages(string|array $prompt): array
    {
        if (is_string($prompt)) {
            return [$prompt, []];
        }

        $messages = array_map(static function (Message|array $m): Message {
            if ($m instanceof Message) {
                return $m;
            }

            return match ($m['role']) {
                'assistant' => new AssistantMessage((string) $m['content']),
                'user' => new UserMessage((string) $m['content']),
                default => new Message((string) $m['role'], (string) $m['content']),
            };
        }, $prompt);

        $last = array_pop($messages);
        if (! $last instanceof UserMessage) {
            throw new InvalidArgumentException('The last message passed to AiGateway must be a user message.');
        }

        return [(string) $last->content, $messages];
    }

    private function recordFailure(string $operation, string $purpose, AiProvider $provider, string $model, int|float $started, ?AiCallContext $context, Throwable $e): void
    {
        Log::warning('AI provider failed, trying the next one', [
            'operation' => $operation,
            'provider' => $provider->value,
            'model' => $model,
            'error' => $e->getMessage(),
        ]);

        $this->recorder->record($operation, $purpose, $provider, $model, new AiUsage, 0, $this->elapsed($started), $context, $e);
    }

    /**
     * @param  list<AiProvider>  $providers
     * @param  array<string, string>  $failures
     */
    private function unavailable(string $operation, array $providers, array $failures, ?Throwable $last): AiUnavailable
    {
        return $providers === []
            ? AiUnavailable::noProviders($operation)
            : AiUnavailable::allFailed($operation, $failures, $last);
    }

    private function timeout(?AiCallContext $context): int
    {
        return $context->timeout ?? (int) config('ai-models.timeout', 60);
    }

    private function elapsed(int|float $started): int
    {
        return (int) round((hrtime(true) - $started) / 1_000_000);
    }
}
