<?php

declare(strict_types=1);

namespace App\Http\Requests\Workspace;

use App\Actions\Workspace\Dashboard\BuildDashboard;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Dashboard filters (any workspace member).
 */
class DashboardRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('access-workspace') ?? false;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            /** KPI period: today, last 7 days (default) or last 30 days. */
            'range' => ['sometimes', 'string', Rule::in(array_keys(BuildDashboard::RANGES))],
        ];
    }

    public function range(): string
    {
        return (string) ($this->validated('range') ?? '7d');
    }
}
