<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\WaTemplateCategory;
use App\Enums\WaTemplateStatus;
use App\Models\Concerns\BelongsToWorkspace;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * WhatsApp message template, tied to the phone-number channel it was created/synced through.
 */
class WhatsappTemplate extends BaseModel
{
    use BelongsToWorkspace;

    /**
     * Mirrors the column defaults so a freshly created model has them before it is re-read.
     *
     * @var array<string, mixed>
     */
    protected $attributes = [
        'status' => 'PENDING',
    ];

    protected function casts(): array
    {
        return [
            'category' => WaTemplateCategory::class,
            'status' => WaTemplateStatus::class,
            'components' => 'array',
            'status_updated_at' => 'datetime',
            'last_synced_at' => 'datetime',
        ];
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
    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
