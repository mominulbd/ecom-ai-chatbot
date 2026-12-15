<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\AiProvider;
use App\Enums\EvalRunStatus;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * One model (provider + model + prompt version) run over an eval set.
 *
 * @property string $id
 * @property string $eval_set_id
 * @property string|null $batch_id
 * @property AiProvider $provider
 * @property string $model
 * @property string $prompt_version
 * @property EvalRunStatus $status
 * @property bool $use_judge
 * @property AiProvider|null $judge_provider
 * @property string|null $judge_model
 * @property bool $is_baseline
 * @property int $total_cases
 * @property int $completed_cases
 * @property int $passed_cases
 * @property float|null $pass_rate
 * @property float|null $judge_score
 * @property array<string, float|null> $scores
 * @property int $cost_usd_micros
 * @property int $judge_cost_usd_micros
 * @property int $input_tokens
 * @property int $output_tokens
 * @property int|null $latency_p50_ms
 * @property int|null $latency_p95_ms
 * @property string|null $error
 * @property Carbon|null $started_at
 * @property Carbon|null $finished_at
 * @property Carbon $created_at
 */
class EvalRun extends BaseModel
{
    protected function casts(): array
    {
        return [
            'provider' => AiProvider::class,
            'judge_provider' => AiProvider::class,
            'status' => EvalRunStatus::class,
            'use_judge' => 'boolean',
            'is_baseline' => 'boolean',
            'total_cases' => 'integer',
            'completed_cases' => 'integer',
            'passed_cases' => 'integer',
            'pass_rate' => 'float',
            'judge_score' => 'float',
            'scores' => 'array',
            'cost_usd_micros' => 'integer',
            'judge_cost_usd_micros' => 'integer',
            'input_tokens' => 'integer',
            'output_tokens' => 'integer',
            'latency_p50_ms' => 'integer',
            'latency_p95_ms' => 'integer',
            'started_at' => 'datetime',
            'finished_at' => 'datetime',
        ];
    }

    /**
     * @return BelongsTo<EvalSet, $this>
     */
    public function set(): BelongsTo
    {
        return $this->belongsTo(EvalSet::class, 'eval_set_id');
    }

    /**
     * @return HasMany<EvalResult, $this>
     */
    public function results(): HasMany
    {
        return $this->hasMany(EvalResult::class);
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /** Short public reference, e.g. "run_3f9a1c". */
    public function reference(): string
    {
        return 'run_'.substr(str_replace('-', '', $this->id), -6);
    }

    /** Model cost of 100 replies (micro-USD), null before any case finished. */
    public function costPer100UsdMicros(): ?int
    {
        return $this->completed_cases > 0 ? (int) round($this->cost_usd_micros / $this->completed_cases * 100) : null;
    }
}
