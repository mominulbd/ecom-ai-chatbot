<?php

declare(strict_types=1);

namespace App\Http\Requests\Couriers;

use App\Support\Phone;
use Illuminate\Foundation\Http\FormRequest;

/**
 * Risk check by `contact_id` or `phone` (any BD format; normalised to E.164). `refresh` bypasses the 24 h cache.
 */
class RiskCheckRequest extends FormRequest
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
            'contact_id' => ['required_without:phone', 'nullable', 'uuid'],
            'phone' => ['required_without:contact_id', 'nullable', 'string', 'max:32', function (string $attr, mixed $value, \Closure $fail): void {
                if ($value !== null && Phone::normalizeBd((string) $value) === null) {
                    $fail(__('couriers.errors.invalid_phone'));
                }
            }],
            'refresh' => ['sometimes', 'boolean'],
        ];
    }
}
