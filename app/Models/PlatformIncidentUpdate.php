<?php

declare(strict_types=1);

namespace App\Models;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One entry on a platform incident timeline (detected | update | banner | resolved). Append-only.
 *
 * @property string $id
 * @property string $incident_id
 * @property string $kind
 * @property string $body
 * @property string|null $user_id
 * @property CarbonImmutable $created_at
 */
class PlatformIncidentUpdate extends BaseModel
{
    public const UPDATED_AT = null;

    /** Microsecond precision so entries written in the same second keep their order. */
    protected $dateFormat = 'Y-m-d H:i:s.uP';

    protected function casts(): array
    {
        return ['created_at' => 'immutable_datetime'];
    }

    /**
     * @return BelongsTo<PlatformIncident, $this>
     */
    public function incident(): BelongsTo
    {
        return $this->belongsTo(PlatformIncident::class, 'incident_id');
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
