<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\Couriers\ConsignmentStatus;
use App\Enums\Couriers\CourierEventSource;
use App\Models\Concerns\BelongsToWorkspace;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Consignment status timeline entry (idempotent per consignment + dedupe_key).
 */
class CourierConsignmentEvent extends BaseModel
{
    use BelongsToWorkspace;

    public const UPDATED_AT = null;

    protected function casts(): array
    {
        return [
            'status' => ConsignmentStatus::class,
            'source' => CourierEventSource::class,
            'occurred_at' => 'datetime',
        ];
    }

    /**
     * @return BelongsTo<CourierConsignment, $this>
     */
    public function consignment(): BelongsTo
    {
        return $this->belongsTo(CourierConsignment::class, 'consignment_id');
    }
}
