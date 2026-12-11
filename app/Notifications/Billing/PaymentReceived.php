<?php

declare(strict_types=1);

namespace App\Notifications\Billing;

use App\Models\Payment;
use App\Models\Workspace;

/** A SaaS payment was confirmed (plan pass or top-up). */
final class PaymentReceived extends BillingNotification
{
    public function __construct(Workspace $workspace, public readonly Payment $payment)
    {
        parent::__construct($workspace);
    }

    public function titleKey(): string
    {
        return 'billing.notifications.payment_received.title';
    }

    public function bodyKey(): string
    {
        return 'billing.notifications.payment_received.body';
    }

    public function params(): array
    {
        return ['total_minor' => $this->payment->amount_minor, 'tran' => $this->payment->tran_id];
    }

    public function url(): string
    {
        return '/billing/invoices';
    }
}
