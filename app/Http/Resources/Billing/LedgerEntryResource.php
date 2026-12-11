<?php

declare(strict_types=1);

namespace App\Http\Resources\Billing;

use App\Models\CreditLedgerEntry;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * One credit ledger movement. `type`: topup | usage | voice | adjustment | plan_grant | expiry_check.
 *
 * @mixin CreditLedgerEntry
 */
class LedgerEntryResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'type' => $this->type->value,
            'delta' => $this->delta,
            'balance_after' => $this->balance_after,
            'description' => $this->description,
            'reference' => $this->reference,
            'occurred_at' => $this->occurred_at->toIso8601String(),
        ];
    }
}
