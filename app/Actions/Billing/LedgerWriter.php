<?php

declare(strict_types=1);

namespace App\Actions\Billing;

use App\Enums\Billing\LedgerType;
use App\Models\CreditLedgerEntry;
use App\Models\Subscription;
use Illuminate\Support\Carbon;

/**
 * Appends a credit ledger entry and moves the subscription's credit balance (caller holds the row lock).
 * Idempotent by `reference` (unique per workspace).
 */
final class LedgerWriter
{
    public function write(
        Subscription $sub,
        LedgerType $type,
        int $delta,
        string $description,
        string $reference,
        ?string $paymentId = null,
        ?string $actorId = null,
        ?Carbon $at = null,
    ): ?CreditLedgerEntry {
        $exists = CreditLedgerEntry::query()->forWorkspace($sub->workspace_id)->where('reference', $reference)->exists();
        if ($exists) {
            return null;
        }

        $sub->credit_balance = max(0, $sub->credit_balance + $delta);
        $sub->save();

        return CreditLedgerEntry::query()->create([
            'workspace_id' => $sub->workspace_id,
            'type' => $type,
            'delta' => $delta,
            'balance_after' => $sub->credit_balance,
            'description' => $description,
            'reference' => $reference,
            'payment_id' => $paymentId,
            'actor_user_id' => $actorId,
            'occurred_at' => $at ?? now(),
        ]);
    }
}
