<?php

declare(strict_types=1);

namespace App\Http\Resources\Couriers;

use App\Models\CourierSetting;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin CourierSetting
 */
class CourierSettingResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'auto_select' => $this->auto_select,
            'auto_book_on_confirm' => $this->auto_book_on_confirm,
            'pickup_address' => $this->pickup_address,
            'default_weight_grams' => $this->default_weight_grams,
            'delivery_note' => $this->delivery_note,
            'fallback_enabled' => $this->fallback_enabled,
            'send_tracking_link' => $this->send_tracking_link,
            'risk_check_enabled' => $this->risk_check_enabled,
            'new_customer_caution' => $this->new_customer_caution,
            'show_risk_badge' => $this->show_risk_badge,
            'block_reported' => $this->block_reported,
        ];
    }
}
