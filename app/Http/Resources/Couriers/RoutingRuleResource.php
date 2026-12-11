<?php

declare(strict_types=1);

namespace App\Http\Resources\Couriers;

use App\Models\CourierRoutingRule;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin CourierRoutingRule
 */
class RoutingRuleResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'position' => $this->position,
            'condition' => $this->condition->value,
            'params' => (object) ($this->params ?? []),
            'action' => $this->action->value,
            'courier' => $this->courier?->value,
            'backup_courier' => $this->backup_courier?->value,
            'is_active' => $this->is_active,
            'matched_count' => $this->matched_count,
        ];
    }
}
