<?php

declare(strict_types=1);

namespace App\Services\Ai\Engine;

use App\Enums\AiProvider;
use App\Enums\ModelTier;
use App\Models\AiSetting;
use App\Services\Ai\AiCallContext;
use App\Services\Ai\AiGateway;
use App\Services\Ai\AiResult;
use App\Services\Ai\AiUnavailable;
use App\Services\Ai\Tools\CheckStockTool;
use App\Services\Ai\Tools\DeliveryChargeTool;
use App\Services\Ai\Tools\DraftOrderTool;
use App\Services\Ai\Tools\RequestHumanTool;
use App\Services\Ai\Tools\SearchKnowledgeTool;
use App\Services\Ai\Tools\SearchProductsTool;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\JsonSchema\JsonSchema;
use Illuminate\Support\Str;
use Throwable;

/**
 * One AI turn (research/09 §4.1): language detection, escalation pre-checks (explicit human request, complaint,
 * anger, repeated question / repeated failure), tool-using generation with structured output, the price/stock
 * verifier (regenerate once, then a safe template + handoff), the low-confidence retry on the Pro tier and the
 * handoff summary. It never sends anything: GenerateAiReply (live) or the Test Lab persists/delivers the result.
 */
final class AgentEngine
{
    /** Intent codes (shared with ANALYTICS, read from messages.ai_meta.intent). */
    public const INTENTS = [
        'price_query', 'size_query', 'stock_query', 'product_query', 'delivery_charge', 'order_placement', 'order_status',
        'return_policy', 'payment', 'complaint', 'greeting', 'other',
    ];

    public function __construct(private readonly AiGateway $ai) {}

    /**
     * @param  array{
     *     history: list<array{role: string, text: string, failed?: bool}>,
     *     channel?: string,
     *     conversation_id?: string|null,
     *     trigger_message_id?: string|null,
     *     contact?: array<string, string|null>|null,
     *     summary?: string|null,
     *     is_first_ai_reply?: bool,
     *     mode?: 'live'|'test_lab'|'suggest',
     *     provider?: AiProvider|null,
     *     now?: CarbonImmutable|null,
     * }  $input
     * @return array<string, mixed> see result()
     */
    public function run(AiSetting $s, array $input): array
    {
        $started = hrtime(true);
        $history = $input['history'];
        $channel = $input['channel'] ?? 'messenger';
        $mode = $input['mode'] ?? 'live';
        $now = $input['now'] ?? CarbonImmutable::now();
        $g = Guardrails::normalize($s->guardrails);

        $run = new TurnRun;
        $run->settings = $s;
        $run->mode = $mode;
        $run->channel = $channel;

        if ($mode === 'live') {
            if (! $s->enabled) {
                return $run->skipped('ai_disabled');
            }
            if ($channel === 'fb_comments' ? ! $s->comments_enabled : (($s->channels ?? [])[$channel] ?? true) === false) {
                return $run->skipped($channel === 'fb_comments' ? 'comments_disabled' : 'channel_disabled');
            }
        }

        $customerTexts = array_values(array_map(fn (array $m): string => $m['text'], array_filter($history, fn (array $m): bool => $m['role'] === 'customer')));
        if ($customerTexts === [] || trim((string) end($customerTexts)) === '') {
            return $run->skipped('no_customer_message');
        }
        $customerTexts = array_slice($customerTexts, -5);

        ['register' => $register, 'detected' => $detected] = LanguageDetector::resolve($s->reply_language ?? 'auto', $customerTexts);
        $run->register = $register;
        $run->detected = $detected;
        $honorific = $s->honorific->value;
        $purpose = match (true) {
            $mode === 'test_lab' => 'test_lab',
            $channel === 'fb_comments' => 'comment',
            $mode === 'suggest' => 'suggest',
            default => 'reply',
        };
        $allowOrders = $channel !== 'fb_comments' && $mode !== 'suggest';
        $canary = 'cnry-'.Str::lower(Str::random(12));
        $isFirst = $input['is_first_ai_reply'] ?? true;
        $run->disclosure = $isFirst && $channel !== 'fb_comments' && $mode !== 'suggest' && $s->disclosure_enabled !== false
            ? trim((string) $s->disclosure_text)
            : '';

        $context = fn (?AiProvider $pin = null): AiCallContext => new AiCallContext(
            conversationId: $input['conversation_id'] ?? null,
            messageId: $input['trigger_message_id'] ?? null,
            isReply: false,
            provider: $pin ?? ($input['provider'] ?? null),
        );
        $summarizer = new HandoffSummarizer($this->ai);
        $run->summarizer = $summarizer;
        $run->history = $history;
        $run->context = $context();

        // ---- Working hours ---------------------------------------------------------------------------------------
        $hours = (array) ($s->working_hours ?? []);
        if ($mode === 'live' && ! WorkingHours::isOpen($hours, $now) && ($hours['away_mode'] ?? 'ai_continues') === 'away_message' && filled($hours['away_message'] ?? null)) {
            return $run->finish('reply', ['text' => Templates::render((string) $hours['away_message'], $input['contact']['name'] ?? null, $s->business_name), 'quick_replies' => [], 'products' => []], null, $started, away: true);
        }

        // ---- Pre-checks ------------------------------------------------------------------------------------------
        if ($mode !== 'suggest') {
            $pre = Escalation::preTurn($history, [
                'handoff_keywords' => $g['handoff_keywords'],
                'escalation' => $g['escalation'],
                'handoff_on_angry' => $g['handoff_on_angry'],
                'handoff_on_complaint' => $g['handoff_on_complaint'],
            ]);
            if ($pre['handoff']) {
                return $run->handoff($pre['reason'], null, $started);
            }
        }

        // ---- Generation ------------------------------------------------------------------------------------------
        $messages = PromptBuilder::messages($history, (int) config('ai-engine.history_messages', 16));
        $embedQuery = function (string $text) use ($context): ?array {
            try {
                $e = $this->ai->embed([$text], purpose: 'embed_query', context: $context());

                return ['vector' => $e->vectors[0], 'model' => $e->model];
            } catch (Throwable) {
                return null; // lexical search only
            }
        };

        $generate = function (ModelTier|string $tier, ?string $correction) use ($s, $channel, $register, $canary, $allowOrders, $input, $messages, $embedQuery, $purpose, $context, $customerTexts, $g, $run): Generation {
            $state = new TurnState;
            $ctx = new ToolContext($s, $channel, $state, $embedQuery, $input['conversation_id'] ?? null);
            $tools = [new SearchProductsTool($ctx), new CheckStockTool($ctx), new DeliveryChargeTool($ctx), new SearchKnowledgeTool($ctx), new RequestHumanTool($ctx)];
            if ($allowOrders) {
                $tools[] = new DraftOrderTool($ctx);
            }

            $result = $this->ai->structured(
                $messages,
                fn (JsonSchema $schema): array => [
                    'reply' => $schema->string()->required(),
                    'confidence' => $schema->number()->min(0)->max(1)->required(),
                    'needs_human' => $schema->boolean()->required(),
                    'reason' => $schema->string()->required(),
                    'product_ids' => $schema->array()->items($schema->string())->required(),
                    'quick_replies' => $schema->array()->items($schema->string())->required(),
                    'intent' => $schema->string()->enum(self::INTENTS)->required(),
                ],
                system: PromptBuilder::system($s, $channel, $register, $canary, $allowOrders, $input['contact'] ?? null, $input['summary'] ?? null, $correction),
                tools: $tools,
                tier: $tier,
                purpose: $purpose,
                context: $context(),
            );
            $run->calls[] = $result;

            $out = (array) ($result->structured ?? []);
            $confidence = is_numeric($out['confidence'] ?? null) ? max(0.0, min(1.0, (float) $out['confidence'])) : 0.0;
            $reply = self::cleanReply((string) ($out['reply'] ?? $result->text), $channel);
            $verification = ReplyVerifier::verify(
                $reply,
                $state->outputs,
                $customerTexts,
                $channel,
                $g['hide_prices_in_comments'],
                $canary,
            );

            return new Generation($result, [
                'reply' => $reply,
                'confidence' => $confidence,
                'needs_human' => (bool) ($out['needs_human'] ?? false),
                'reason' => (string) ($out['reason'] ?? ''),
                'product_ids' => array_values(array_filter((array) ($out['product_ids'] ?? []), 'is_string')),
                'quick_replies' => array_values(array_filter((array) ($out['quick_replies'] ?? []), 'is_string')),
                'intent' => in_array($out['intent'] ?? null, self::INTENTS, true) ? $out['intent'] : 'other',
            ], $state, $verification);
        };

        $generateVerified = function (ModelTier|string $tier) use ($generate, $run): Generation {
            $first = $generate($tier, null);
            if ($first->verification['passed']) {
                return $first;
            }
            $run->regenerated = true;
            $run->blockedDraft = ['reply' => $first->output['reply'], 'issues' => $first->verification['issues']];
            $correction = implode("\n", [
                'Your previous draft reply failed verification:',
                ...array_map(fn (string $i): string => "- {$i}", $first->verification['issues']),
                'Rewrite it. State prices, delivery charges and stock ONLY exactly as returned by tools in this turn (call them again if needed).',
                'Do not include links that were not returned by tools. In public comment replies do not write prices if told not to.',
                "Previous draft (do not repeat its mistakes):\n\"\"\"".mb_substr($first->output['reply'], 0, 1200).'"""',
            ]);

            return $generate($tier, $correction);
        };

        $tier = $s->model_tier ?? ModelTier::Standard;
        $threshold = Guardrails::threshold($g);

        try {
            $gen = $generateVerified($tier);

            // Low confidence -> one retry on the Pro tier before handing off.
            if ($gen->verification['passed'] && ! $gen->output['needs_human'] && $gen->state->humanRequest === null
                && $gen->output['confidence'] < $threshold && $tier !== ModelTier::Pro) {
                $run->escalatedToPro = true;
                try {
                    $pro = $generateVerified(ModelTier::Pro);
                    if ($pro->verification['passed'] && $pro->output['confidence'] >= $gen->output['confidence']) {
                        $gen = $pro;
                    }
                } catch (Throwable $e) {
                    report($e);
                }
            }
        } catch (AiUnavailable $e) {
            $run->failovers = $e->failures;

            return $run->handoff('ai_unavailable', null, $started, customerText: Templates::get('unavailable', $register, $honorific), useLlmSummary: false);
        } catch (Throwable $e) {
            report($e);

            return $run->handoff('invalid_output', null, $started, detail: mb_substr($e->getMessage(), 0, 200), customerText: Templates::get('unavailable', $register, $honorific), useLlmSummary: false);
        }

        // ---- Decide ----------------------------------------------------------------------------------------------
        if (! $gen->verification['passed']) {
            return $run->handoff('verifier_failed', $gen, $started, detail: mb_substr(implode('; ', $gen->verification['issues']), 0, 300), customerText: Templates::get('price_check', $register, $honorific));
        }

        if ($mode === 'suggest') {
            return $run->finish('reply', ['text' => $gen->output['reply'], 'quick_replies' => [], 'products' => []], $gen, $started);
        }

        if ($gen->output['needs_human'] || $gen->state->humanRequest !== null) {
            $detail = $gen->state->humanRequest['reason'] ?? $gen->output['reason'] ?: null;

            return $run->handoff('model_requested', $gen, $started, detail: $detail, customerText: trim($gen->output['reply']) ?: Templates::get('handoff', $register, $honorific), keepOrderDraft: true);
        }

        if ($g['handoff_on_low_confidence'] && $gen->output['confidence'] < $threshold) {
            return $run->handoff('low_confidence', $gen, $started, detail: mb_substr(sprintf('confidence %.2f: %s', $gen->output['confidence'], $gen->output['reason']), 0, 300));
        }

        $noHits = $gen->state->retrievalCalls > 0 && $gen->state->retrievalHits === 0;
        if ($noHits && ($g['escalation'] === 'cautious' || ($g['escalation'] === 'balanced' && $gen->output['confidence'] < 0.7))) {
            return $run->handoff('no_retrieval_hits', $gen, $started, detail: mb_substr($gen->output['reason'], 0, 300));
        }

        $products = [];
        if ($channel !== 'fb_comments') {
            foreach (array_unique($gen->output['product_ids']) as $id) {
                if (isset($gen->state->products[$id])) {
                    $products[] = $gen->state->products[$id];
                }
            }
            $products = array_slice($products, 0, 5);
        }

        $reply = ['text' => $gen->output['reply'], 'quick_replies' => self::quickReplies($gen->output['quick_replies'], $channel), 'products' => $products];
        $draft = $gen->state->orderDraft;

        if ($draft !== null && $draft['requires_human_approval']) {
            $detail = 'total '.($draft['total_minor'] / 100).' BDT';
            $brief = $summarizer->handoff($history, 'order_needs_approval', $detail, $context());

            return $run->finish('reply', $reply, $gen, $started, handoff: ['reason' => 'order_needs_approval', 'detail' => $detail, ...$brief], orderDraft: $draft);
        }

        return $run->finish('reply', $reply, $gen, $started, orderDraft: $draft);
    }

    public static function cleanReply(string $text, string $channel): string
    {
        $t = (string) preg_replace('/^(assistant|ai|bot)\s*:\s*/iu', '', trim($text));
        $t = $channel === 'whatsapp'
            ? (string) preg_replace('/\*\*(.+?)\*\*/u', '*$1*', $t)
            : (string) preg_replace(['/\*\*(.+?)\*\*/u', '/__(.+?)__/u'], '$1', $t);
        $t = (string) preg_replace('/^#{1,6}\s+/mu', '', $t);

        $max = (int) config('ai-engine.max_reply_chars', 1800);
        if (mb_strlen($t) > $max) {
            $cut = mb_substr($t, 0, $max);
            $lastBreak = max((int) mb_strrpos($cut, '।'), (int) mb_strrpos($cut, '. '), (int) mb_strrpos($cut, "\n"));
            $t = $lastBreak > $max * 0.6 ? mb_substr($cut, 0, $lastBreak + 1) : $cut;
        }

        return $t;
    }

    /**
     * @param  list<string>  $list
     * @return list<array{title: string, payload: string}>
     */
    public static function quickReplies(array $list, string $channel): array
    {
        if ($channel === 'fb_comments') {
            return [];
        }
        $out = [];
        foreach ($list as $raw) {
            $title = mb_substr(trim($raw), 0, 20);
            if ($title === '' || in_array($title, array_column($out, 'title'), true)) {
                continue;
            }
            $out[] = ['title' => $title, 'payload' => $title];
            if (count($out) >= 3) {
                break;
            }
        }

        return $out;
    }

    /**
     * @param  list<AiResult>  $calls
     * @return array{input_tokens: int, output_tokens: int, cost_usd_micros: int}
     */
    public static function totals(array $calls): array
    {
        $t = ['input_tokens' => 0, 'output_tokens' => 0, 'cost_usd_micros' => 0];
        foreach ($calls as $c) {
            $t['input_tokens'] += $c->usage->inputTokens;
            $t['output_tokens'] += $c->usage->outputTokens;
            $t['cost_usd_micros'] += $c->costUsdMicros;
        }

        return $t;
    }
}
