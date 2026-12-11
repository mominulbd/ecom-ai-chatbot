<?php

declare(strict_types=1);

namespace App\Http\Requests\Commerce;

use Illuminate\Foundation\Http\FormRequest;

/** Live order summary (no writes). */
class QuoteOrderRequest extends FormRequest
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
            'district' => ['nullable', 'string', 'max:60'],
            'area' => ['nullable', 'string', 'max:60'],
            'delivery_zone_id' => ['nullable', 'uuid'],
            'delivery_charge_minor' => ['nullable', 'integer', 'min:0'],
            'discount_minor' => ['nullable', 'integer', 'min:0'],
            'items' => ['sometimes', 'array', 'max:50'],
            'items.*.variant_id' => ['required', 'uuid'],
            'items.*.quantity' => ['required', 'integer', 'min:1', 'max:1000'],
            'items.*.unit_price_minor' => ['nullable', 'integer', 'min:0'],
        ];
    }
}
