<?php

declare(strict_types=1);

namespace App\Http\Resources\Commerce;

use App\Models\OrderItem;
use App\Support\Money;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin OrderItem
 */
class OrderItemResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'product_id' => $this->product_id,
            'variant_id' => $this->variant_id,
            'product_name' => $this->product_name,
            'variant_title' => $this->variant_title,
            'sku' => $this->sku,
            'image_url' => $this->image_url,
            'unit_price_minor' => (int) $this->unit_price_minor,
            'unit_price_formatted' => Money::format((int) $this->unit_price_minor),
            'quantity' => (int) $this->quantity,
            'line_total_minor' => (int) $this->line_total_minor,
            'line_total_formatted' => Money::format((int) $this->line_total_minor),
        ];
    }
}
