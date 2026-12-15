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
            'deleted' => 'array',
            'timeline' => 'array',
            'attempts' => 'integer',
            'resolved_at' => 'datetime',
        ];
    }

    /**
     * @return BelongsTo<Workspace, $this>
     */
    public function workspace(): BelongsTo
    {
        return $this->belongsTo(Workspace::class);
    }

    /**
     * @return BelongsTo<Channel, $this>
     */
    public function channel(): BelongsTo
    {
        return $this->belongsTo(Channel::class);
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function resolver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'resolved_by');
    }

    /**
     * Appends one processing step to the timeline (not saved).
     */
    public function addTimeline(string $event, ?string $note = null, ?string $actor = null): static
    {
        $timeline = $this->timeline ?? [];
        $timeline[] = array_filter(['at' => now()->toIso8601String(), 'event' => $event, 'note' => $note, 'actor' => $actor], fn ($v) => $v !== null);
        $this->timeline = $timeline;

        return $this;
    }
}
