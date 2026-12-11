<?php

declare(strict_types=1);

namespace App\Notifications\Billing;

use App\Models\Workspace;

/** The pass moved to grace (AI paused, inbox works) or dropped to Free. */
final class PassStatusChanged extends BillingNotification
{
    public function __construct(Workspace $workspace, public readonly string $status, public readonly string $date)
    {
        parent::__construct($workspace);
    }

    public function titleKey(): string
    {
        return "billing.notifications.status_{$this->status}.title";
    }

    public function bodyKey(): string
    {
        return "billing.notifications.status_{$this->status}.body";
    }

    public function params(): array
    {
        return ['date' => $this->date, 'grace' => (int) config('billing.grace_days')];
    }

    public function url(): string
    {
        return '/billing/plans';
    }
}
