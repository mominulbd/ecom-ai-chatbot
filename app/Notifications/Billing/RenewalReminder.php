<?php

declare(strict_types=1);

namespace App\Notifications\Billing;

use App\Models\Workspace;

/** The pass (or trial) ends in 3 days, tomorrow or today (T-3 / T-1 / T-0). */
final class RenewalReminder extends BillingNotification
{
    public function __construct(Workspace $workspace, public readonly int $daysLeft, public readonly string $planName, public readonly string $endsOn, public readonly bool $trial = false)
    {
        parent::__construct($workspace);
    }

    public function titleKey(): string
    {
        $prefix = $this->trial ? 'trial' : 'renewal';

        return "billing.notifications.{$prefix}_".min($this->daysLeft, 3).'.title';
    }

    public function bodyKey(): string
    {
        $prefix = $this->trial ? 'trial' : 'renewal';

        return "billing.notifications.{$prefix}_".min($this->daysLeft, 3).'.body';
    }

    public function params(): array
    {
        return ['plan' => $this->planName, 'date' => $this->endsOn, 'days' => $this->daysLeft, 'grace' => (int) config('billing.grace_days')];
    }

    public function url(): string
    {
        return '/billing/plans';
    }
}
