<?php

declare(strict_types=1);

namespace App\Http\Requests\Couriers;

use App\Enums\Couriers\CourierZone;
use Illuminate\Validation\Rule;

class UpdateCourierAccountRequest extends ManageCouriersRequest
{
    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'store_id' => ['sometimes', 'nullable', 'string', 'max:64'],
            'store_name' => ['sometimes', 'nullable', 'string', 'max:255'],
            'usage_label' => ['sometimes', 'nullable', 'string', 'max:120'],
            'is_default' => ['sometimes', 'boolean'],
            'is_backup' => ['sometimes', 'boolean'],
            'cod_sync' => ['sometimes', 'boolean'],
            'zones' => ['sometimes', 'array'],
            'zones.*' => [Rule::enum(CourierZone::class)],
            'pickup_area_id' => ['sometimes', 'nullable', 'integer'],
        ];
    }
}
