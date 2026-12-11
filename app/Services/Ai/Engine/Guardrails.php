<?php

declare(strict_types=1);

namespace App\Services\Ai\Engine;

/**
 * Normalised `ai_settings.guardrails` (jsonb) with defaults. Also holds the handoff rules.
 */
final class Guardrails
{
    public const ESCALATION_LEVELS = ['cautious', 'balanced', 'autonomous'];

    /**
     * @return array{
     *     allowed_topics: list<string>, blocked_topics: list<string>, decline_message: string|null,
     *     hide_prices_in_comments: bool, max_discount_percent: int, handoff_keywords: list<string>,
     *     human_approval_above_minor: int|null, escalation: string, confidence_threshold: float|null,
     *     handoff_on_angry: bool, handoff_on_complaint: bool, handoff_on_low_confidence: bool,
     *     auto_return_minutes: int|null
     * }
     */
    public static function defaults(): array
    {
        return [
            'allowed_topics' => [],
            'blocked_topics' => [],
            'decline_message' => null,
            'hide_prices_in_comments' => true,
            'max_discount_percent' => 0,
            'handoff_keywords' => [],
            'human_approval_above_minor' => null,
            'escalation' => 'balanced',
            'confidence_threshold' => null,
            'handoff_on_angry' => true,
            'handoff_on_complaint' => true,
            'handoff_on_low_confidence' => true,
            'auto_return_minutes' => null,
        ];
    }

    /**
     * @param  array<string, mixed>|null  $raw
     * @return array<string, mixed>
     */
    public static function normalize(?array $raw): array
    {
        $g = array_merge(self::defaults(), array_intersect_key($raw ?? [], self::defaults()));

        foreach (['allowed_topics', 'blocked_topics', 'handoff_keywords'] as $k) {
            $g[$k] = array_values(array_filter(array_map(fn ($v): string => trim((string) $v), (array) $g[$k]), fn (string $v): bool => $v !== ''));
        }
        foreach (['hide_prices_in_comments', 'handoff_on_angry', 'handoff_on_complaint', 'handoff_on_low_confidence'] as $k) {
            $g[$k] = (bool) $g[$k];
        }
        $g['max_discount_percent'] = max(0, min(50, (int) $g['max_discount_percent']));
        $g['human_approval_above_minor'] = $g['human_approval_above_minor'] === null ? null : max(0, (int) $g['human_approval_above_minor']);
        $g['escalation'] = in_array($g['escalation'], self::ESCALATION_LEVELS, true) ? $g['escalation'] : 'balanced';
        $g['confidence_threshold'] = $g['confidence_threshold'] === null ? null : max(0.0, min(1.0, (float) $g['confidence_threshold']));
        $g['auto_return_minutes'] = $g['auto_return_minutes'] === null ? null : max(1, (int) $g['auto_return_minutes']);
        $g['decline_message'] = filled($g['decline_message']) ? (string) $g['decline_message'] : null;

        return $g;
    }

    /**
     * @param  array<string, mixed>  $g  normalised guardrails
     */
    public static function threshold(array $g): float
    {
        return $g['confidence_threshold'] ?? Escalation::confidenceThreshold($g['escalation']);
    }
}
