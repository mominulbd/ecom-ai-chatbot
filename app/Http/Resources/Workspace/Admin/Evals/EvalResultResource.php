<?php

declare(strict_types=1);

namespace App\Http\Resources\Workspace\Admin\Evals;

use App\Models\EvalResult;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * One case result in a run: output, rule checks, judge grade, tokens, cost and latency.
 *
 * @mixin EvalResult
 */
class EvalResultResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'case' => $this->whenLoaded('case', fn () => $this->case === null ? null : EvalCaseResource::make($this->case)->resolve($request)),
            'eval_case_id' => $this->eval_case_id,
            'output' => $this->output,
            'needs_human' => $this->needs_human,
            'detected_language' => $this->detected_language,
            'passed' => $this->passed,
            'checks' => (object) ($this->checks ?? []),
            'judge_score' => $this->judge_score,
            'judge_scores' => $this->judge_scores,
            'judge_notes' => $this->judge_notes,
            'input_tokens' => $this->input_tokens,
            'output_tokens' => $this->output_tokens,
            'cost_usd_micros' => $this->cost_usd_micros,
            'judge_cost_usd_micros' => $this->judge_cost_usd_micros,
            'latency_ms' => $this->latency_ms,
            'error' => $this->error,
        ];
    }
}
