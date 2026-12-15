<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\Platform\IncidentSeverity;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Platform-wide incident declared from Admin → System health (platform table, no tenant scope).
 * Read the active one with App\Services\Platform\Incident::current().
 *
 * @property string $id
 * @property int $number
 * @property string $title
 * @property string $message_en
 * @property string $message_bn
 * @property IncidentSeverity $severity
 * @property string $status
 * @property bool $show_banner
 * @property CarbonImmutable $started_at
 * @property CarbonImmutable|null $resolved_at
 * @property string|null $declared_by
 * @property string|null $resolved_by
 */
class PlatformIncident extends BaseModel
{
    public const string ACTIVE = 'active';

    public const string RESOLVED = 'resolved';

    protected function casts(): array
    {
        return [
            'number' => 'integer',
            'severity' => IncidentSeverity::class,
            'show_banner' => 'boolean',
            'started_at' => 'immutable_datetime',
            'resolved_at' => 'immutable_datetime',
        ];
    }

    /** "INC-0142". */
    public function code(): string
    {
        return 'INC-'.str_pad((string) $this->number, 4, '0', STR_PAD_LEFT);
    }

    public function isActive(): bool
    {
        return $this->status === self::ACTIVE;
    }

    /**
     * @param  Builder<self>  $query
     * @return Builder<self>
     */
    public function scopeActive(Builder $query): Builder
    {
        return $query->where('status', self::ACTIVE);
    }

    /**
     * @return HasMany<PlatformIncidentUpdate, $this>
     */
    public function updates(): HasMany
    {
        return $this->hasMany(PlatformIncidentUpdate::class, 'incident_id');
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function declaredBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'declared_by');
    }
}
