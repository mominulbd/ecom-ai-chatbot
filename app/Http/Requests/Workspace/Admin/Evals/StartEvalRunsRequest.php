<?php

declare(strict_types=1);

namespace App\Http\Requests\Workspace\Admin\Evals;

use App\Enums\AiProvider;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Start runs: one per (set × target). Each target is a provider plus an optional model id (default: standard tier).
 */
class StartEvalRunsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('platform-admin') ?? false;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'set_ids' => ['required', 'array', 'min:1', 'max:50'],
            'set_ids.*' => ['uuid', 'distinct', Rule::exists('eval_sets', 'id')],
            'targets' => ['required', 'array', 'min:1', 'max:8'],
            'targets.*.provider' => ['required', Rule::enum(AiProvider::class)],
            'targets.*.model' => ['nullable', 'string', 'max:120', 'regex:/^[A-Za-z0-9._:\/-]+$/'],
            'judge' => ['boolean'],
            'reason' => ['nullable', 'string', 'max:500'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'targets.required' => 'Choose at least one provider/model to run.',
            'set_ids.required' => 'Choose at least one eval set.',
        ];
    }
}
