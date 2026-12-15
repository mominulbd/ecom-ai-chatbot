<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\Channels\WaitlistPriority;
use App\Enums\Channels\WaitlistStatus;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A merchant waiting for (or holding) a WhatsApp onboarding slot. Platform table (no tenant scope):
 * always go through App\Services\Channels\WhatsAppSlots.
 *
 * @property string $id
 * @property string $workspace_id
 * @property string|null $requested_by
 * @property WaitlistPriority $priority
 * @property WaitlistPriority|null $priority_override
 * @property int $sort_key
 * @property WaitlistStatus $status
 * @property CarbonImmutable $requested_at
 * @property CarbonImmutable|null $reserved_at
 * @property CarbonImmutable|null $reserved_until
 * @property string|null $reserved_by
 * @property CarbonImmutable|null $notified_at
 * @property CarbonImmutable|null $onboarded_at
 * @property CarbonImmutable|null $cancelled_at
 * @property string|null $note
 * @property-read Workspace $workspace
 */
class WhatsappWaitlistEntry extends BaseModel
{
    protected $table = 'whatsapp_waitlist';

    protected function casts(): array
    {
        return [
            'priority' => WaitlistPriority::class,
            'priority_override' => WaitlistPriority::class,
            'status' => WaitlistStatus::class,
            'sort_key' => 'integer',
            'requested_at' => 'immutable_datetime',
            'reserved_at' => 'immutable_datetime',
            'reserved_until' => 'immutable_datetime',
            'notified_at' => 'immutable_datetime',
            'onboarded_at' => 'immutable_datetime',
            'cancelled_at' => 'immutable_datetime',
        ];
    }

    public function effectivePriority(): WaitlistPriority
    {
        return $this->priority_override ?? $this->priority;
    }

    public function isActiveReservation(): bool
    {
        return $this->status === WaitlistStatus::Reserved && $this->reserved_until !== null && $this->reserved_until->isFuture();
    }

    /**
     * Open entries (waiting or reserved) in queue order: effective priority, then sort key.
     *
     * @param  Builder<self>  $query
     * @return Builder<self>
     */
    public function scopeQueue(Builder $query): Builder
    {
        $rank = "case coalesce(priority_override, priority) when 'paid' then 1 when 'pilot' then 2 else 3 end";

        return $query->whereIn('status', WaitlistStatus::open())->orderByRaw($rank)->orderBy('sort_key')->orderBy('id');
    }

    /**
     * @return BelongsTo<Workspace, $this>
     */
    public function workspace(): BelongsTo
    {
        return $this->belongsTo(Workspace::class);
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function reservedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reserved_by');
    }
}
