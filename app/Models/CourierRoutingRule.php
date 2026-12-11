<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\Couriers\CourierCode;
use App\Enums\Couriers\RoutingAction;
use App\Enums\Couriers\RoutingCondition;
use App\Models\Concerns\BelongsToWorkspace;

/**
 * Smart routing rule. Evaluated top to bottom by `position`; the first match wins.
 *
 * @property RoutingCondition $condition
 * @property RoutingAction $action
 * @property array<string, mixed> $params
 */
class CourierRoutingRule extends BaseModel
{
    use BelongsToWorkspace;

    /** @var array<string, mixed> */
    protected $attributes = ['params' => '{}'];

    protected function casts(): array
    {
        return [
            'position' => 'integer',
            'condition' => RoutingCondition::class,
            'action' => RoutingAction::class,
            'courier' => CourierCode::class,
            'backup_courier' => CourierCode::class,
            'params' => 'array',
            'is_active' => 'boolean',
            'matched_count' => 'integer',
        ];
    }
}
