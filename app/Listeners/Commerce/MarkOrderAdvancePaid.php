<?php

declare(strict_types=1);

namespace App\Listeners\Commerce;

use App\Actions\Commerce\RecordOrderAdvancePayment;
use App\Events\Billing\OrderAdvancePaid;
use App\Support\Tenancy\CurrentWorkspace;

/** Marks the order when a customer pays its advance through BILLING's payment link (auto-discovered listener). */
class MarkOrderAdvancePaid
{
    public function __construct(private RecordOrderAdvancePayment $record) {}

    public function handle(OrderAdvancePaid $event): void
    {
        CurrentWorkspace::runAs($event->payment->workspace_id, fn () => $this->record->handle($event->payment));
    }
}
