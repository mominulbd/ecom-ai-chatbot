<?php

declare(strict_types=1);

namespace App\Services\Ai;

use App\Models\ModelPrice;

/**
 * Estimates the cost of a call in micro-USD from `model_prices` (current row) or config('ai-models.prices').
 */
class CostEstimator
{
    /** @var array<string, array{input: int, output: int, cached_input: int|null, audio_minute: int|null}|null> */
    private array $cache = [];

    public function estimate(string $provider, string $model, AiUsage $usage): int
    {
        $price = $this->price($provider, $model);
        if ($price === null) {
            return 0;
        }

        $uncached = max(0, $usage->inputTokens - $usage->cachedInputTokens);
        $cachedRate = $price['cached_input'] ?? $price['input'];

        $tokens = $uncached * $price['input']
            + $usage->cachedInputTokens * $cachedRate
            + $usage->outputTokens * $price['output'];

        $audio = $usage->audioSeconds * ($price['audio_minute'] ?? 0) / 60;

        return (int) round($tokens / 1_000_000 + $audio);
    }

    /**
     * @return array{input: int, output: int, cached_input: int|null, audio_minute: int|null}|null
     */
    public function price(string $provider, string $model): ?array
    {
        $key = $provider.'/'.$model;

        if (array_key_exists($key, $this->cache)) {
            return $this->cache[$key];
        }

        $row = ModelPrice::query()
            ->where('provider', $provider)
            ->where('model', $model)
            ->where('effective_from', '<=', now())
            ->where(fn ($q) => $q->whereNull('effective_to')->orWhere('effective_to', '>', now()))
            ->orderByDesc('effective_from')
            ->first();

        if ($row !== null) {
            return $this->cache[$key] = [
                'input' => $row->input_per_mtok_usd_micros,
                'output' => $row->output_per_mtok_usd_micros,
                'cached_input' => $row->cached_input_per_mtok_usd_micros,
                'audio_minute' => $row->per_audio_minute_usd_micros,
            ];
        }

        /** @var array{input?: int, output?: int, cached_input?: int, audio_minute?: int}|null $config */
        $config = config("ai-models.prices.{$model}");

        return $this->cache[$key] = $config === null ? null : [
            'input' => (int) ($config['input'] ?? 0),
            'output' => (int) ($config['output'] ?? 0),
            'cached_input' => isset($config['cached_input']) ? (int) $config['cached_input'] : null,
            'audio_minute' => isset($config['audio_minute']) ? (int) $config['audio_minute'] : null,
        ];
    }
}
