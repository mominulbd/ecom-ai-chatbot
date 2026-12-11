<?php

declare(strict_types=1);

namespace App\Services\Ai\Engine;

use App\Models\AiSetting;
use App\Services\Ai\AiCallContext;
use App\Services\Ai\AiResult;

/**
 * Run-level bookkeeping for one AgentEngine turn and the builders for its result array.
 *
 * Result shape: {status: reply|handoff|skipped, skip_reason, reply: {text, quick_replies, products}|null,
 * disclosure_included, away, order_draft, handoff: {reason, detail, summary, suggested_reply}|null,
 * meta (stored in messages.ai_meta), debug (Test Lab inspector)}.
 */
final class TurnRun
{
    public AiSetting $settings;

    public string $mode = 'live';

    public string $channel = 'messenger';

    public string $register = 'bn';

    public ?string $detected = null;

    public string $disclosure = '';

    public bool $regenerated = false;

    public bool $escalatedToPro = false;

    /** @var array{reply: string, issues: list<string>}|null */
    public ?array $blockedDraft = null;

    /** @var array<string, string> */
    public array $failovers = [];

    /** @var list<AiResult> */
    public array $calls = [];

    /** @var list<array{role: string, text: string, failed?: bool}> */
    public array $history = [];

    public ?HandoffSummarizer $summarizer = null;

    public ?AiCallContext $context = null;

    /**
     * @return array<string, mixed>
     */
    public function skipped(string $reason): array
    {
        return [
            'status' => 'skipped',
            'skip_reason' => $reason,
            'reply' => null,
            'disclosure_included' => false,
            'away' => false,
            'order_draft' => null,
            'handoff' => null,
            'meta' => null,
            'debug' => $this->debug(null, 0),
        ];
    }

    /**
     * @param  array{text: string, quick_replies: list<array{title: string, payload: string}>, products: list<array<string, mixed>>}|null  $reply
     * @param  array<string, mixed>|null  $handoff
     * @param  array<string, mixed>|null  $orderDraft
     * @return array<string, mixed>
     */
    public function finish(string $status, ?array $reply, ?Generation $gen, int|float $started, ?array $handoff = null, ?array $orderDraft = null, bool $away = false): array
    {
        $latency = (int) round((hrtime(true) - $started) / 1_000_000);
        $disclosureIncluded = false;
        if ($reply !== null && $this->disclosure !== '' && ! $away && ! str_contains($reply['text'], $this->disclosure)) {
            $reply['text'] = $this->disclosure."\n\n".$reply['text'];
            $disclosureIncluded = true;
        }

        $verifier = $gen ? ['passed' => $gen->verification['passed'], 'issues' => $gen->verification['issues']] : null;
        $threshold = Guardrails::threshold(Guardrails::normalize($this->settings->guardrails));

        return [
            'status' => $status,
            'skip_reason' => null,
            'reply' => $reply,
            'disclosure_included' => $disclosureIncluded,
            'away' => $away,
            'order_draft' => $orderDraft,
            'handoff' => $handoff,
            'meta' => [
                'provider' => $gen?->result->provider->value,
                'model' => $gen?->result->model ?? 'none',
                'confidence' => $gen?->output['confidence'],
                'intent' => $gen?->output['intent'],
                'tool_calls' => array_map(fn (array $t): array => ['name' => $t['name'], 'ok' => $t['ok']], $gen?->state->trace ?? []),
                'sources' => array_map(fn (array $src): array => [
                    'kind' => $src['kind'] === 'product' ? 'product' : 'knowledge',
                    'id' => (string) $src['id'],
                    'title' => $src['title'] ?? null,
                ], $gen?->state->sources ?? []),
                // ANALYTICS "unanswered": nothing usable from tools/knowledge, or the AI had to hand over unsure.
                'unanswered' => $gen === null
                    || in_array($handoff['reason'] ?? null, ['low_confidence', 'no_retrieval_hits', 'model_requested', 'ai_unavailable', 'invalid_output'], true)
                    || ($gen->state->retrievalCalls > 0 && $gen->state->retrievalHits === 0 && ($gen->state->sources === [])),
                'verifier' => $verifier,
                'low_confidence' => $gen !== null && $gen->output['confidence'] < $threshold,
                'handoff_reason' => isset($handoff['reason']) ? Escalation::category($handoff['reason']) : null,
                'handoff_detail' => $handoff['reason'] ?? null,
                'latency_ms' => $latency,
            ],
            'debug' => $this->debug($gen, $latency),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function handoff(
        string $reason,
        ?Generation $gen,
        int|float $started,
        ?string $detail = null,
        ?string $customerText = null,
        bool $keepOrderDraft = false,
        bool $useLlmSummary = true,
    ): array {
        $brief = $useLlmSummary && $this->summarizer !== null && $this->mode !== 'suggest'
            ? $this->summarizer->handoff($this->history, $reason, $detail, $this->context)
            : HandoffSummarizer::fallback($this->history, $reason, $detail);

        $honorific = $this->settings->honorific->value;
        $text = $customerText ?? Templates::get('handoff', $this->register, $honorific);

        return $this->finish(
            'handoff',
            ['text' => $text, 'quick_replies' => [], 'products' => []],
            $gen,
            $started,
            handoff: ['reason' => $reason, 'detail' => $detail, ...$brief],
            orderDraft: $keepOrderDraft ? $gen?->state->orderDraft : null,
        );
    }

    /**
     * @return array<string, mixed>
     */
    private function debug(?Generation $gen, int $latency): array
    {
        $calls = [...$this->calls, ...($this->summarizer->calls ?? [])];
        $totals = AgentEngine::totals($calls);
        $last = $gen?->result;

        return [
            'provider' => $last?->provider->value,
            'model' => $last?->model,
            'tier' => $this->settings->model_tier->value,
            'confidence' => $gen?->output['confidence'],
            'model_reason' => $gen?->output['reason'],
            'intent' => $gen?->output['intent'],
            'tool_calls' => $gen?->state->trace ?? [],
            'sources' => $gen?->state->sources ?? [],
            'verifier' => $gen ? ['passed' => $gen->verification['passed'], 'issues' => $gen->verification['issues'], 'amounts_minor' => $gen->verification['amounts_minor'], 'stock_claims' => $gen->verification['stock_claims']] : ['passed' => true, 'issues' => [], 'amounts_minor' => [], 'stock_claims' => []],
            'blocked_draft' => $this->blockedDraft,
            'latency_ms' => $latency,
            'input_tokens' => $totals['input_tokens'],
            'output_tokens' => $totals['output_tokens'],
            'cost_usd_micros' => $totals['cost_usd_micros'],
            'detected_language' => $this->detected,
            'register' => $this->register,
            'failovers' => $this->failovers !== [] ? $this->failovers : ($last->failovers ?? []),
            'regenerated' => $this->regenerated,
            'escalated_to_pro' => $this->escalatedToPro,
        ];
    }
}
