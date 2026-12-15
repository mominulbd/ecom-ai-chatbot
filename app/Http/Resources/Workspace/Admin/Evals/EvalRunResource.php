<?php

declare(strict_types=1);

namespace App\Http\Resources\Workspace\Admin\Evals;

use App\Models\EvalRun;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * An eval run with its aggregate scores (money in micro-USD; the page converts to BDT at fx.bdt_per_usd).
 *
 * @mixin EvalRun
 */
class EvalRunResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'reference' => $this->reference(),
            'eval_set_id' => $this->eval_set_id,
            'set_name' => $this->whenLoaded('set', fn () => $this->set?->name),
            'batch_id' => $this->batch_id,
            'provider' => $this->provider->value,
            'model' => $this->model,
            'prompt_version' => $this->prompt_version,
            'status' => $this->status->value,
            'use_judge' => $this->use_judge,
            'judge_provider' => $this->judge_provider?->value,
            'judge_model' => $this->judge_model,
            'is_baseline' => $this->is_baseline,
            'total_cases' => $this->total_cases,
            'completed_cases' => $this->completed_cases,
            'passed_cases' => $this->passed_cases,
            'pass_rate' => $this->pass_rate,
            'judge_score' => $this->judge_score,
            'scores' => (object) ($this->scores ?? []),
            'cost_usd_micros' => $this->cost_usd_micros,
            'judge_cost_usd_micros' => $this->judge_cost_usd_micros,
            'cost_per_100_usd_micros' => $this->costPer100UsdMicros(),
            'input_tokens' => $this->input_tokens,
            'output_tokens' => $this->output_tokens,
            'latency_p50_ms' => $this->latency_p50_ms,
            'latency_p95_ms' => $this->latency_p95_ms,
            'error' => $this->error,
            'created_by' => $this->whenLoaded('creator', fn () => $this->creator?->name),
            'started_at' => $this->started_at?->toIso8601String(),
            'finished_at' => $this->finished_at?->toIso8601String(),
            'created_at' => $this->created_at->toIso8601String(),
        ];
    }
}
