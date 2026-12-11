<?php

declare(strict_types=1);

namespace App\Notifications\Billing;

use App\Models\Workspace;

/** 80% / 100% of the cycle's AI replies used (100% = AI switched to human-only). */
final class UsageAlert extends BillingNotification
{
    public function __construct(Workspace $workspace, public readonly int $threshold, public readonly int $used, public readonly int $quota)
    {
        parent::__construct($workspace);
    }

    public function kind(): string
    {
        return $this->threshold >= 100 ? 'ai_exhausted' : 'ai_usage_80';
    }

    public function titleKey(): string
    {
        return $this->threshold >= 100 ? 'billing.notifications.usage_100.title' : 'billing.notifications.usage_80.title';
    }

    public function bodyKey(): string
    {
        return $this->threshold >= 100 ? 'billing.notifications.usage_100.body' : 'billing.notifications.usage_80.body';
    }

    public function params(): array
    {
        return ['used' => $this->used, 'quota' => $this->quota, 'percent' => $this->threshold];
    }

    public function url(): string
    {
        return '/billing/top-up';
    }

    public function meta(): array
    {
        return ['threshold' => $this->threshold];
    }
}
