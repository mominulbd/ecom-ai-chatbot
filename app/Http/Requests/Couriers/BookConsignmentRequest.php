<?php

declare(strict_types=1);

namespace App\Http\Requests\Couriers;

use App\Enums\Couriers\CourierCode;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Any workspace member (agents included) can book, track and cancel parcels.
 */
class BookConsignmentRequest extends FormRequest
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
            'courier' => ['nullable', Rule::enum(CourierCode::class), Rule::notIn([CourierCode::BdCourier->value])],
            'cod_minor' => ['nullable', 'integer', 'min:0', 'max:100000000'],
            'weight_grams' => ['nullable', 'integer', 'min:100', 'max:30000'],
            'delivery_type' => ['nullable', Rule::in(['home', 'point', 'express'])],
            'note' => ['nullable', 'string', 'max:500'],
            'mark_shipped' => ['sometimes', 'boolean'],
            'send_tracking' => ['sometimes', 'boolean'],
            'force' => ['sometimes', 'boolean'],
        ];
    }

    public function courier(): ?CourierCode
    {
        $c = $this->validated('courier');

        return $c ? CourierCode::from((string) $c) : null;
    }
}
