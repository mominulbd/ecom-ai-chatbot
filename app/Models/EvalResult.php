<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * The output of one eval case in one run, with rule checks and the optional LLM-judge score.
 *
 * @property string $id
 * @property string $eval_run_id
 * @property string $eval_case_id
 * @property string $output
 * @property bool|null $needs_human
 * @property string|null $detected_language
 * @property bool $passed
 * @property array<string, array{passed: bool|null, detail?: mixed}> $checks
 * @property float|null $judge_score
 * @property array<string, int>|null $judge_scores
 * @property string|null $judge_notes
 * @property int $input_tokens
 * @property int $output_tokens
 * @property int $cost_usd_micros
 * @property int $judge_cost_usd_micros
 * @property int|null $latency_ms
 * @property string|null $error
 */
class EvalResult extends BaseModel
{
    protected function casts(): array
    {
        return [
            'needs_human' => 'boolean',
            'passed' => 'boolean',
            'checks' => 'array',
            'judge_score' => 'float',
            'judge_scores' => 'array',
            'input_tokens' => 'integer',
            'output_tokens' => 'integer',
            'cost_usd_micros' => 'integer',
            'judge_cost_usd_micros' => 'integer',
            'latency_ms' => 'integer',
        ];
    }

    /**
     * @return BelongsTo<EvalRun, $this>
     */
    public function run(): BelongsTo
    {
        return $this->belongsTo(EvalRun::class, 'eval_run_id');
    }

    /**
     * @return BelongsTo<EvalCase, $this>
     */
    public function case(): BelongsTo
    {
        return $this->belongsTo(EvalCase::class, 'eval_case_id');
    }
}
