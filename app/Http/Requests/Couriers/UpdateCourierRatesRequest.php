<?php

declare(strict_types=1);

namespace App\Http\Requests\Couriers;

use App\Enums\Couriers\CourierCode;
use App\Enums\Couriers\CourierZone;
use Illuminate\Validation\Rule;

class UpdateCourierRatesRequest extends ManageCouriersRequest
{
    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'rates' => ['required', 'array', 'max:60'],
            'rates.*.courier' => ['required', Rule::enum(CourierCode::class)],
            'rates.*.zone' => ['required', Rule::enum(CourierZone::class)],
            'rates.*.charge_minor' => ['required', 'integer', 'min:0', 'max:10000000'],
            'rates.*.cod_fee_bps' => ['nullable', 'integer', 'min:0', 'max:2000'],
            'rates.*.pickup_note' => ['nullable', 'string', 'max:120'],
            'rates.*.pickup_closed' => ['nullable', 'boolean'],
        ];
    }
}
