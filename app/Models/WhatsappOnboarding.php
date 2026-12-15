<?php

declare(strict_types=1);

namespace App\Models;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One completed WhatsApp Embedded Signup (counts against Meta's rolling 7-day onboarding cap).
 * Platform table (no tenant scope): written by App\Services\Channels\WhatsAppSlots::recordOnboarding().
 *
 * @property string $id
 * @property string $workspace_id
 * @property string|null $channel_id
 * @property string|null $user_id
 * @property string|null $phone_number_id
 * @property string|null $waba_id
 * @property bool $coexistence
 * @property CarbonImmutable $completed_at
 */
class WhatsappOnboarding extends BaseModel
{
    protected function casts(): array
    {
        return [
            'coexistence' => 'boolean',
            'completed_at' => 'immutable_datetime',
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
