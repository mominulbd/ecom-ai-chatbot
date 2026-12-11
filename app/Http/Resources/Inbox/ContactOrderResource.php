<?php

declare(strict_types=1);

namespace App\Http\Resources\Inbox;

use App\Models\Order;
use App\Support\Money;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Compact order row for the inbox customer panel / CRM purchase history (the full shape is
 * App\Http\Resources\Commerce\OrderResource).
 *
 * @mixin Order
 */
class ContactOrderResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => (string) $this->id,
            'number' => (int) $this->number,
            'status' => $this->status->value,
            'source' => $this->source->value,
            'total_minor' => (int) $this->total_minor,
            'total_formatted' => Money::format((int) $this->total_minor, app()->getLocale()),
            'items_summary' => $this->whenLoaded('items', fn () => $this->items->map(fn ($i) => trim(($i->product_name ?? $i->name ?? '').' ×'.(int) ($i->quantity ?? 1)))->implode(', ')),
            'conversation_id' => $this->conversation_id,
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
