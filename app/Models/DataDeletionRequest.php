<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\DataDeletionSource;
use App\Enums\DataDeletionStatus;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Meta data-deletion / deauthorize callbacks and tenant deletion requests (platform table).
 */
class DataDeletionRequest extends BaseModel
{
    public const UPDATED_AT = null;

    protected function casts(): array
    {
        return [
            'source' => DataDeletionSource::class,
            'status' => DataDeletionStatus::class,
            'payload' => 'array',
            'completed_at' => 'datetime',
        ];
    }

    /**
     * @return BelongsTo<Workspace, $this>
     */
    public function workspace(): BelongsTo
    {
        return $this->belongsTo(Workspace::class);
    }
}
