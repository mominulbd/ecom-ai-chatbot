<?php

declare(strict_types=1);

namespace App\Http\Requests\Couriers;

class UpdateCourierSettingsRequest extends ManageCouriersRequest
{
    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'auto_select' => ['sometimes', 'boolean'],
            'auto_book_on_confirm' => ['sometimes', 'boolean'],
            'pickup_address' => ['sometimes', 'nullable', 'string', 'max:500'],
            'default_weight_grams' => ['sometimes', 'integer', 'min:100', 'max:30000'],
            'delivery_note' => ['sometimes', 'nullable', 'string', 'max:500'],
            'fallback_enabled' => ['sometimes', 'boolean'],
            'send_tracking_link' => ['sometimes', 'boolean'],
            'risk_check_enabled' => ['sometimes', 'boolean'],
            'new_customer_caution' => ['sometimes', 'boolean'],
            'show_risk_badge' => ['sometimes', 'boolean'],
            'block_reported' => ['sometimes', 'boolean'],
        ];
    }
}
