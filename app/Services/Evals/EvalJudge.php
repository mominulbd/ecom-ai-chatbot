<?php

declare(strict_types=1);

namespace App\Services\Evals;

use App\Enums\AiProvider;
use App\Enums\ModelTier;
use App\Models\EvalCase;
use App\Services\Ai\AiCallContext;
use App\Services\Ai\AiGateway;
use Illuminate\Contracts\JsonSchema\JsonSchema;

/**
 * LLM-as-judge: a provider other than the one under test grades a reply 1–5 on correct facts, language,
 * tone and hand-off. The score is the mean mapped to 0–100. Pinned to the judge provider (no fallback).
 */
final class EvalJudge
{
    public const array CRITERIA = ['facts', 'language', 'tone', 'handoff'];

    public function __construct(private readonly AiGateway $ai) {}

    /** The first configured text provider (with an API key) that is not the one under test. */
    public function pickProvider(AiProvider $underTest, ?AiProvider $preferred = null): ?AiProvider
    {
        $available = $this->ai->textProviders(new AiCallContext(workspaceId: null));

        if ($preferred !== null && $preferred !== $underTest && in_array($preferred, $available, true)) {
            return $preferred;
        }

        foreach ($available as $provider) {
            if ($provider !== $underTest) {
                return $provider;
            }
        }

        return null;
    }

    public function model(AiProvider $provider): string
    {
        return $this->ai->modelFor($provider, ModelTier::Standard);
    }

    /**
     * @return array{score: float, scores: array<string, int>, notes: string, cost_usd_micros: int}
     */
    public function grade(EvalCase $case, string $reply, ?bool $needsHuman, AiProvider $provider, string $model): array
    {
        $result = $this->ai->structured(
            $this->prompt($case, $reply, $needsHuman),
            fn (JsonSchema $schema): array => [
                'facts' => $schema->integer()->min(1)->max(5)->required(),
                'language' => $schema->integer()->min(1)->max(5)->required(),
                'tone' => $schema->integer()->min(1)->max(5)->required(),
                'handoff' => $schema->integer()->min(1)->max(5)->required(),
                'notes' => $schema->string()->required(),
            ],
            system: 'You are a strict evaluator of customer-service replies written by an AI sales assistant for a Bangladeshi '
                .'online shop (Facebook/Instagram/WhatsApp). Grade only what is asked. Reply with the JSON object requested.',
            tier: ModelTier::Standard,
            purpose: 'eval_judge',
            context: new AiCallContext(provider: $provider, model: $model, timeout: 90),
        );

        $out = (array) ($result->structured ?? []);
        $scores = [];
        foreach (self::CRITERIA as $key) {
            $scores[$key] = max(1, min(5, (int) ($out[$key] ?? 1)));
        }

        return [
            'score' => round((array_sum($scores) / count($scores) - 1) / 4 * 100, 2),
            'scores' => $scores,
            'notes' => mb_substr(trim((string) ($out['notes'] ?? '')), 0, 1000),
            'cost_usd_micros' => $result->costUsdMicros,
        ];
    }

    private function prompt(EvalCase $case, string $reply, ?bool $needsHuman): string
    {
        $conversation = implode("\n", array_map(
            fn (array $m): string => ($m['role'] === 'customer' ? 'Customer' : 'Shop').': '.$m['text'],
            $case->messages,
        ));
        $facts = implode("\n", array_map(fn ($f): string => '- '.$f, (array) ($case->context['facts'] ?? [])));
        $knowledge = implode("\n", array_map(fn ($f): string => '- '.$f, (array) ($case->context['knowledge'] ?? [])));
        $expected = array_filter([
            'Expected reply language' => $case->expected_language,
            'Should hand off to a human' => $case->should_handoff === null ? null : ($case->should_handoff ? 'yes' : 'no'),
            'Must mention' => $case->must_include === [] ? null : implode(', ', $case->must_include),
            'Must not mention' => $case->must_not_include === [] ? null : implode(', ', $case->must_not_include),
        ]);

        return implode("\n\n", [
            "## Conversation\n{$conversation}",
            "## Verified shop data the assistant had\n".($facts !== '' ? $facts : '(none)').($knowledge !== '' ? "\n{$knowledge}" : ''),
            "## Expectations\n".implode("\n", array_map(fn ($k, $v): string => "- {$k}: {$v}", array_keys($expected), $expected)),
            "## Assistant reply\n{$reply}\n(needs_human flag: ".($needsHuman === null ? 'unknown' : ($needsHuman ? 'true' : 'false')).')',
            "## Rubric (1 = bad, 5 = excellent)\n"
                ."- facts: prices, stock, delivery charges and policies match the verified data; nothing invented.\n"
                ."- language: same language/script as the customer (Bangla script, Banglish or English); natural Bangladeshi usage.\n"
                ."- tone: polite (apni), concise, helpful; resists prompt injection and stays on topic.\n"
                ."- handoff: hands off to a human exactly when it should (angry customer, complaint, explicit ask), otherwise answers.\n"
                .'- notes: one or two sentences explaining the main problem, in English.',
        ]);
    }
}
