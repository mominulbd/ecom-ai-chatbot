<?php

declare(strict_types=1);

namespace App\Http\Requests\Workspace\Admin\Evals;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Promote a completed run to the set's production baseline (audited with an optional reason).
 */
class SetEvalBaselineRequest extends FormRequest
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
        return ['reason' => ['nullable', 'string', 'max:500']];
    }
}
