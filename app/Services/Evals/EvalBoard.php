<?php

declare(strict_types=1);

namespace App\Services\Evals;

use App\Enums\AiProvider;
use App\Enums\EvalRunStatus;
use App\Enums\ModelTier;
use App\Models\EvalRun;
use App\Models\EvalSet;
use App\Services\Ai\AiGateway;
use Illuminate\Support\Collection;

/**
 * Read models for the admin eval pages: per-set release gate (latest run vs the production baseline),
 * trend, model comparison and the provider/model picker.
 */
final class EvalBoard
{
    /** A release is blocked when a set's pass rate drops by more than this many points vs the baseline. */
    public const float MAX_DROP_PTS = 2.0;

    public function __construct(private readonly AiGateway $ai) {}

    /**
     * @return list<array<string, mixed>>
     */
    public function sets(): array
    {
        $sets = EvalSet::query()->withCount('cases')->orderBy('name')->get();
        $runs = EvalRun::query()->whereIn('eval_set_id', $sets->modelKeys())->latest()->get()->groupBy('eval_set_id');

        return array_values($sets->map(fn (EvalSet $set): array => $this->setRow($set, $runs->get($set->id, collect())))->all());
    }

    /**
     * @param  Collection<int, EvalRun>  $runs  newest first
     * @return array<string, mixed>
     */
    public function setRow(EvalSet $set, Collection $runs): array
    {
        $completed = $runs->where('status', EvalRunStatus::Completed)->values();
        $latest = $completed->first();
        $baseline = $completed->firstWhere('is_baseline', true) ?? $completed->get(1);
        $delta = ($latest?->pass_rate !== null && $baseline?->pass_rate !== null && $latest->id !== $baseline->id)
            ? round($latest->pass_rate - $baseline->pass_rate, 1)
            : ($latest !== null && $baseline !== null && $latest->id === $baseline->id ? 0.0 : null);

        $gate = match (true) {
            $latest === null => $runs->contains(fn (EvalRun $r): bool => $r->status->isActive()) ? 'running' : 'no_runs',
            $baseline === null => 'no_baseline',
            $delta !== null && $delta < -self::MAX_DROP_PTS => 'failed',
            default => 'pass',
        };

        return [
            'id' => $set->id,
            'name' => $set->name,
            'slug' => $set->slug,
            'description' => $set->description,
            'cases_count' => (int) ($set->cases_count ?? 0),
            'language_mix' => (object) ($set->language_mix ?? []),
            'latest' => $latest ? self::summary($latest) : null,
            'baseline' => $baseline ? self::summary($baseline) : null,
            'delta' => $delta,
            'gate' => $gate,
            'active_runs' => $runs->filter(fn (EvalRun $r): bool => $r->status->isActive())->count(),
            'trend' => $completed->take(12)->reverse()->pluck('pass_rate')->filter(fn ($v): bool => $v !== null)->map(fn ($v): float => (float) $v)->values()->all(),
        ];
    }

    /**
     * Latest completed run per provider + model, best pass rate first (side-by-side model comparison).
     *
     * @return Collection<int, EvalRun>
     */
    public function comparison(EvalSet $set): Collection
    {
        return EvalRun::query()->where('eval_set_id', $set->id)->where('status', EvalRunStatus::Completed->value)
            ->latest()->get()
            ->unique(fn (EvalRun $r): string => $r->provider->value.'|'.$r->model.'|'.$r->prompt_version)
            ->sortByDesc(fn (EvalRun $r): array => [$r->pass_rate ?? -1, $r->judge_score ?? -1])
            ->values();
    }

    /**
     * Providers for the "New run" dialog: whether a key is configured and the tier models.
     *
     * @return list<array{provider: string, configured: bool, models: array<string, string>}>
     */
    public function providers(): array
    {
        return array_map(fn (AiProvider $p): array => [
            'provider' => $p->value,
            'configured' => filled(config("ai.providers.{$p->value}.key")),
            'models' => collect(ModelTier::cases())->mapWithKeys(fn (ModelTier $t): array => [$t->value => $this->ai->modelFor($p, $t)])->all(),
        ], AiProvider::cases());
    }

    /**
     * @return array<string, mixed>
     */
    public static function summary(EvalRun $run): array
    {
        return [
            'id' => $run->id,
            'reference' => $run->reference(),
            'provider' => $run->provider->value,
            'model' => $run->model,
            'prompt_version' => $run->prompt_version,
            'pass_rate' => $run->pass_rate,
            'judge_score' => $run->judge_score,
            'is_baseline' => $run->is_baseline,
            'finished_at' => $run->finished_at?->toIso8601String(),
        ];
    }
}
