<?php

declare(strict_types=1);

namespace App\Http\Requests\Workspace\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Create a global feature flag.
 */
class StoreFeatureFlagRequest extends FormRequest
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
            'key' => ['required', 'string', 'max:100', 'regex:/^[a-z0-9_]+(\.[a-z0-9_]+)*$/', Rule::unique('feature_flags', 'key')],
            'description' => ['nullable', 'string', 'max:500'],
            'enabled' => ['boolean'],
            'rollout_percent' => ['integer', 'min:0', 'max:100'],
            'is_kill_switch' => ['boolean'],
        ];
    }
}
