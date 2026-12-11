<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\WebhookProvider;
use App\Enums\WebhookStatus;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Raw Meta webhook store (platform table, replay source of truth).
 */
class WebhookEvent extends BaseModel
{
    public $timestamps = false;

    protected function casts(): array
    {
        return [
            'provider' => WebhookProvider::class,
            'status' => WebhookStatus::class,
            'body' => 'array',
            'signature_ok' => 'boolean',
            'received_at' => 'datetime',
            'last_attempt_at' => 'datetime',
            'processed_at' => 'datetime',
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
