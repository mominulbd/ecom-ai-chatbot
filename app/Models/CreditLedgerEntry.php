<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\Billing\LedgerType;
use App\Models\Concerns\BelongsToWorkspace;
use Carbon\CarbonImmutable;

/**
 * One movement of top-up credits (append only).
 *
 * @property string $id
 * @property string $workspace_id
 * @property LedgerType $type
 * @property int $delta
 * @property int $balance_after
 * @property string $description
 * @property string $reference
 * @property string|null $payment_id
 * @property string|null $actor_user_id
 * @property CarbonImmutable $occurred_at
 */
class CreditLedgerEntry extends BaseModel
{
    use BelongsToWorkspace;

    protected function casts(): array
    {
        return [
            'type' => LedgerType::class,
            'delta' => 'integer',
            'balance_after' => 'integer',
            'occurred_at' => 'datetime',
        ];
    }
}
