<?php

declare(strict_types=1);

namespace App\Http\Resources\Commerce;

use App\Models\CommerceSetting;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin CommerceSetting
 */
class CommerceSettingResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'low_stock_threshold' => (int) $this->low_stock_threshold,
            'stock_rules' => $this->rules(),
            'free_delivery_threshold_minor' => $this->free_delivery_threshold_minor,
            'free_delivery_inside_dhaka_only' => (bool) $this->free_delivery_inside_dhaka_only,
            'advance_for_high_risk' => (bool) $this->advance_for_high_risk,
            'order_prefix' => (string) $this->order_prefix,
            'invoice_size' => $this->invoice_size,
            'return_window_days' => (int) $this->return_window_days,
            'auto_cancel_hours' => $this->auto_cancel_hours,
        ];
    }
}
