<?php

declare(strict_types=1);

namespace App\Support\Platform;

/**
 * The LLM price table (platform setting `llm.prices`): USD per 1M tokens (input / output / cached input)
 * and USD per audio minute, one row per model. Defaults come from config('ai-models.prices') (micro-USD).
 * App\Services\Ai\CostEstimator reads it through micros() when no `model_prices` row applies.
 *
 * @phpstan-type PriceRow array{model: string, provider: string|null, input: float, output: float, cached_input: float|null, audio_minute: float|null}
 */
final class LlmPriceTable
{
    public const string KEY = 'llm.prices';

    /**
     * Current rows (stored setting, else the config defaults).
     *
     * @return list<PriceRow>
     */
    public static function rows(): array
    {
        /** @var list<PriceRow> $rows */
        $rows = PlatformSetting::get(self::KEY, self::defaults());

        return $rows;
    }

    /**
     * Price of one model in micro-USD (per 1M tokens / per audio minute), or null when it has no row.
     *
     * @return array{input: int, output: int, cached_input: int|null, audio_minute: int|null}|null
     */
    public static function micros(string $model): ?array
    {
        foreach (self::rows() as $row) {
            if ($row['model'] === $model) {
                return [
                    'input' => self::toMicros($row['input']) ?? 0,
                    'output' => self::toMicros($row['output']) ?? 0,
                    'cached_input' => self::toMicros($row['cached_input']),
                    'audio_minute' => self::toMicros($row['audio_minute']),
                ];
            }
        }

        return null;
    }

    /**
     * Rows built from config('ai-models.prices') (the code defaults).
     *
     * @return list<PriceRow>
     */
    public static function defaults(): array
    {
        /** @var array<string, array{input?: int, output?: int, cached_input?: int, audio_minute?: int}> $prices */
        $prices = config('ai-models.prices', []);
        $rows = [];

        foreach ($prices as $model => $p) {
            $rows[] = [
                'model' => (string) $model,
                'provider' => self::providerFor((string) $model),
                'input' => (float) (($p['input'] ?? 0) / 1_000_000),
                'output' => (float) (($p['output'] ?? 0) / 1_000_000),
                'cached_input' => isset($p['cached_input']) ? $p['cached_input'] / 1_000_000 : null,
                'audio_minute' => isset($p['audio_minute']) ? $p['audio_minute'] / 1_000_000 : null,
            ];
        }

        return $rows;
    }

    /**
     * Normalise submitted / stored rows (types, trimmed names, provider filled from config when blank).
     *
     * @param  array<mixed>  $rows
     * @return list<PriceRow>
     */
    public static function normalise(array $rows): array
    {
        $out = [];

        foreach ($rows as $row) {
            if (! is_array($row) || blank($row['model'] ?? null)) {
                continue;
            }

            $model = trim((string) $row['model']);
            $out[] = [
                'model' => $model,
                'provider' => filled($row['provider'] ?? null) ? trim((string) $row['provider']) : self::providerFor($model),
                'input' => self::num($row['input'] ?? 0) ?? 0.0,
                'output' => self::num($row['output'] ?? 0) ?? 0.0,
                'cached_input' => self::num($row['cached_input'] ?? null),
                'audio_minute' => self::num($row['audio_minute'] ?? null),
            ];
        }

        return $out;
    }

    /** The provider whose config (tiers, embedding, transcription) names this model. */
    public static function providerFor(string $model): ?string
    {
        /** @var array<string, array<string, mixed>> $providers */
        $providers = config('ai-models.providers', []);

        foreach ($providers as $provider => $cfg) {
            $models = [...array_values((array) ($cfg['tiers'] ?? [])), $cfg['embedding'] ?? null, $cfg['transcription'] ?? null];
            if (in_array($model, $models, true)) {
                return (string) $provider;
            }
        }

        return null;
    }

    private static function num(mixed $value): ?float
    {
        return $value === null || $value === '' ? null : round((float) $value, 6);
    }

    private static function toMicros(?float $usd): ?int
    {
        return $usd === null ? null : (int) round($usd * 1_000_000);
    }
}
