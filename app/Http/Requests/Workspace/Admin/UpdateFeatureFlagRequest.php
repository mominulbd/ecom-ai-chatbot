<?php

declare(strict_types=1);

namespace App\Http\Requests\Workspace\Admin;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Update a global feature flag (enable, rollout %, kill switch).
 */
class UpdateFeatureFlagRequest extends FormRequest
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
            'description' => ['sometimes', 'nullable', 'string', 'max:500'],
            'enabled' => ['sometimes', 'boolean'],
            'rollout_percent' => ['sometimes', 'integer', 'min:0', 'max:100'],
            'is_kill_switch' => ['sometimes', 'boolean'],
            'reason' => ['nullable', 'string', 'max:500'],
        ];
    }
}
