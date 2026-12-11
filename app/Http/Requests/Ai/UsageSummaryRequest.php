<?php

declare(strict_types=1);

namespace App\Http\Requests\Ai;

use App\Actions\Ai\UsageSummary;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** AI usage summary filters: period (today | 7d | 30d | this_month | last_month) or from/to dates. */
class UsageSummaryRequest extends FormRequest
{
    public function authorize(): bool
    {
        return (bool) $this->user()?->can('access-workspace');
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'period' => ['sometimes', Rule::in(UsageSummary::PERIODS)],
            'from' => ['sometimes', 'date', 'required_with:to'],
            'to' => ['sometimes', 'date', 'after_or_equal:from', 'required_with:from'],
        ];
    }

    /**
     * @return string|array{0: string, 1: string}
     */
    public function period(): string|array
    {
        return $this->filled('from') ? [(string) $this->input('from'), (string) $this->input('to')] : (string) $this->input('period', '30d');
    }
}
