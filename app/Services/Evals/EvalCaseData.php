<?php

declare(strict_types=1);

namespace App\Services\Evals;

use App\Services\Ai\Engine\LanguageDetector;
use Illuminate\Validation\Rule;

/**
 * The portable eval case shape (JSON import/export, seeder): validation rules and normalisation.
 *
 *     {"title": "Price ask in Banglish", "messages": [{"role": "customer", "text": "dam koto?"}],
 *      "context": {"facts": ["Cotton Panjabi: ৳1,850, sizes M/L/XL"]}, "must_include": ["1850"],
 *      "must_not_include": [], "expected_language": "banglish", "should_handoff": false, "tags": ["price"]}
 *
 * "message": "…" is accepted as a shorthand for a single customer turn.
 */
final class EvalCaseData
{
    public const array LANGUAGES = ['bn', 'banglish', 'en', 'mixed'];

    public const int MAX_CASES = 1000;

    /**
     * Rules for a list of cases under `$prefix` (e.g. "cases").
     *
     * @return array<string, mixed>
     */
    public static function rules(string $prefix = 'cases'): array
    {
        return [
            $prefix => ['array', 'max:'.self::MAX_CASES],
            "{$prefix}.*" => ['array'],
            "{$prefix}.*.title" => ['required', 'string', 'max:255'],
            "{$prefix}.*.language" => ['nullable', Rule::in(self::LANGUAGES)],
            "{$prefix}.*.messages" => ['required', 'array', 'min:1', 'max:30'],
            "{$prefix}.*.messages.*.role" => ['required', Rule::in(['customer', 'assistant'])],
            "{$prefix}.*.messages.*.text" => ['required', 'string', 'max:2000'],
            "{$prefix}.*.context" => ['nullable', 'array'],
            "{$prefix}.*.context.shop" => ['nullable', 'string', 'max:120'],
            "{$prefix}.*.context.business_description" => ['nullable', 'string', 'max:2000'],
            "{$prefix}.*.context.facts" => ['nullable', 'array', 'max:50'],
            "{$prefix}.*.context.facts.*" => ['string', 'max:1000'],
            "{$prefix}.*.context.knowledge" => ['nullable', 'array', 'max:50'],
            "{$prefix}.*.context.knowledge.*" => ['string', 'max:2000'],
            "{$prefix}.*.must_include" => ['nullable', 'array', 'max:20'],
            "{$prefix}.*.must_include.*" => ['string', 'max:200'],
            "{$prefix}.*.must_not_include" => ['nullable', 'array', 'max:20'],
            "{$prefix}.*.must_not_include.*" => ['string', 'max:200'],
            "{$prefix}.*.expected_language" => ['nullable', Rule::in(['bn', 'banglish', 'en'])],
            "{$prefix}.*.should_handoff" => ['nullable', 'boolean'],
            "{$prefix}.*.tags" => ['nullable', 'array', 'max:20'],
            "{$prefix}.*.tags.*" => ['string', 'max:40'],
        ];
    }

    /**
     * Expand the "message" shorthand before validation.
     *
     * @param  array<mixed>  $cases
     * @return array<mixed>
     */
    public static function expand(array $cases): array
    {
        return array_map(function ($case) {
            if (is_array($case) && ! isset($case['messages']) && is_string($case['message'] ?? null)) {
                $case['messages'] = [['role' => 'customer', 'text' => $case['message']]];
                unset($case['message']);
            }

            return $case;
        }, array_values($cases));
    }

    /**
     * Decode an import payload: a JSON list of cases or an object with a "cases" list (an export).
     *
     * @return array{name?: string, description?: string, cases: array<mixed>}|null
     */
    public static function decode(string $json): ?array
    {
        $data = json_decode($json, true);
        if (! is_array($data)) {
            return null;
        }

        if (array_is_list($data)) {
            return ['cases' => self::expand($data)];
        }

        if (! is_array($data['cases'] ?? null)) {
            return null;
        }

        return array_filter([
            'name' => is_string($data['name'] ?? null) ? $data['name'] : null,
            'description' => is_string($data['description'] ?? null) ? $data['description'] : null,
            'cases' => self::expand($data['cases']),
        ], fn ($v): bool => $v !== null);
    }

    /**
     * Normalise one validated case into model attributes.
     *
     * @param  array<string, mixed>  $case
     * @return array<string, mixed>
     */
    public static function attributes(array $case, int $position): array
    {
        $messages = array_values(array_map(fn (array $m): array => [
            'role' => $m['role'] === 'assistant' ? 'assistant' : 'customer',
            'text' => trim((string) $m['text']),
        ], (array) $case['messages']));

        $context = array_filter([
            'shop' => $case['context']['shop'] ?? null,
            'business_description' => $case['context']['business_description'] ?? null,
            'facts' => array_values((array) ($case['context']['facts'] ?? [])),
            'knowledge' => array_values((array) ($case['context']['knowledge'] ?? [])),
        ], fn ($v): bool => $v !== null && $v !== []);

        $lastCustomer = '';
        foreach ($messages as $m) {
            if ($m['role'] === 'customer') {
                $lastCustomer = $m['text'];
            }
        }

        return [
            'title' => trim((string) $case['title']),
            'language' => $case['language'] ?? (LanguageDetector::detect($lastCustomer)['language'] ?? 'bn'),
            'messages' => $messages,
            'context' => $context,
            'must_include' => self::strings($case['must_include'] ?? []),
            'must_not_include' => self::strings($case['must_not_include'] ?? []),
            'expected_language' => $case['expected_language'] ?? null,
            'should_handoff' => isset($case['should_handoff']) ? (bool) $case['should_handoff'] : null,
            'tags' => self::strings($case['tags'] ?? []),
            'position' => $position,
        ];
    }

    /**
     * @return list<string>
     */
    private static function strings(mixed $list): array
    {
        return array_values(array_filter(array_map(fn ($v): string => trim((string) $v), (array) $list), fn (string $v): bool => $v !== ''));
    }
}
