<?php

declare(strict_types=1);

namespace App\Http\Resources\Couriers;

use App\Models\CourierConsignmentEvent;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin CourierConsignmentEvent
 */
class ConsignmentEventResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'status' => $this->status->value,
            'raw_status' => $this->raw_status,
            'note' => $this->note,
            'source' => $this->source->value,
            'occurred_at' => $this->occurred_at->toIso8601String(),
        ];
    }
}
