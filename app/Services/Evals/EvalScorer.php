<?php

declare(strict_types=1);

namespace App\Services\Evals;

use App\Models\EvalCase;
use App\Services\Ai\Engine\LanguageDetector;
use App\Support\BanglaDigits;

/**
 * Deterministic rule checks for one eval output:
 *  - language: Bangla script vs Latin script (bn expects ≥ 60% Bangla letters; banglish/en expect < 25%);
 *  - must_include: every phrase present (case-insensitive; "a|b" accepts either; digits compared as Latin without separators);
 *  - must_not_include: none present;
 *  - handoff: the model's needs_human flag equals should_handoff.
 * A check whose expectation is not set is skipped (passed = null). The case passes when no check failed.
 */
final class EvalScorer
{
    /**
     * @return array{passed: bool, detected_language: string|null, checks: array<string, array{passed: bool|null, detail: mixed}>}
     */
    public static function score(EvalCase $case, string $reply, ?bool $needsHuman): array
    {
        $detected = LanguageDetector::detect($reply);
        $checks = [
            'language' => self::language($case->expected_language, $detected),
            'must_include' => self::includes($reply, $case->must_include),
            'must_not_include' => self::excludes($reply, $case->must_not_include),
            'handoff' => $case->should_handoff === null
                ? ['passed' => null, 'detail' => null]
                : ['passed' => $needsHuman === $case->should_handoff, 'detail' => ['expected' => $case->should_handoff, 'actual' => $needsHuman]],
        ];

        return [
            'passed' => ! in_array(false, array_column($checks, 'passed'), true),
            'detected_language' => $detected['language'],
            'checks' => $checks,
        ];
    }

    /** Lowercase, Latin digits, no thousands separators inside numbers, collapsed spaces. */
    public static function normalize(string $text): string
    {
        $text = mb_strtolower(BanglaDigits::toLatin($text));
        $text = (string) preg_replace('/(?<=\d)[,\x{00A0}\x{2009}\x{202F}](?=\d)/u', '', $text);

        return trim((string) preg_replace('/\s+/u', ' ', $text));
    }

    public static function contains(string $haystack, string $phrase): bool
    {
        $haystack = self::normalize($haystack);

        foreach (explode('|', $phrase) as $option) {
            $option = self::normalize($option);
            if ($option !== '' && str_contains($haystack, $option)) {
                return true;
            }
        }

        return false;
    }

    /**
     * @param  array{language: string|null, bangla_ratio: float}  $detected
     * @return array{passed: bool|null, detail: mixed}
     */
    private static function language(?string $expected, array $detected): array
    {
        if ($expected === null || $expected === '') {
            return ['passed' => null, 'detail' => null];
        }

        $ratio = $detected['bangla_ratio'];
        $passed = match ($expected) {
            LanguageDetector::BN => $ratio >= 0.6,
            default => $detected['language'] !== null && $ratio < 0.25,
        };

        return ['passed' => $passed, 'detail' => [
            'expected' => $expected,
            'script' => $ratio >= 0.6 ? 'bangla' : ($ratio < 0.25 ? 'latin' : 'mixed'),
            'bangla_ratio' => round($ratio, 2),
        ]];
    }

    /**
     * @param  list<string>  $phrases
     * @return array{passed: bool|null, detail: mixed}
     */
    private static function includes(string $reply, array $phrases): array
    {
        if ($phrases === []) {
            return ['passed' => null, 'detail' => null];
        }

        $missing = array_values(array_filter($phrases, fn (string $p): bool => ! self::contains($reply, $p)));

        return ['passed' => $missing === [], 'detail' => ['missing' => $missing]];
    }

    /**
     * @param  list<string>  $phrases
     * @return array{passed: bool|null, detail: mixed}
     */
    private static function excludes(string $reply, array $phrases): array
    {
        if ($phrases === []) {
            return ['passed' => null, 'detail' => null];
        }

        $found = array_values(array_filter($phrases, fn (string $p): bool => self::contains($reply, $p)));

        return ['passed' => $found === [], 'detail' => ['found' => $found]];
    }
}
