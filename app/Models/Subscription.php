<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\Billing\BillingCycle;
use App\Enums\Billing\SubscriptionStatus;
use App\Models\Concerns\BelongsToWorkspace;
use App\Services\Billing\UsageProp;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * The workspace's current pass (one row per workspace).
 *
 * @property string $id
 * @property string $workspace_id
 * @property string $plan_key
 * @property SubscriptionStatus $status
 * @property BillingCycle $billing_cycle
 * @property CarbonImmutable $current_period_start
 * @property CarbonImmutable $current_period_end
 * @property CarbonImmutable|null $ends_at
 * @property CarbonImmutable|null $trial_ends_at
 * @property CarbonImmutable|null $grace_ends_at
 * @property int $ai_replies_quota
 * @property int $credit_balance
 * @property int $overflow_debited
 * @property array<string, int> $addons
 * @property array<string, string|null> $billing_details
 * @property array<string, string> $notices
 * @property string|null $last_payment_method
 * @property string|null $last_payment_label
 * @property-read Plan|null $plan
 */
class Subscription extends BaseModel
{
    use BelongsToWorkspace;

    /** @var array<string, string> */
    protected $attributes = ['addons' => '{}', 'billing_details' => '{}', 'notices' => '{}'];

    protected static function booted(): void
    {
        // Keep the denormalised workspaces.plan (admin lists, WorkspaceResource) in sync.
        static::saved(static function (self $sub): void {
            if ($sub->wasChanged('plan_key') || $sub->wasRecentlyCreated) {
                Workspace::query()->whereKey($sub->workspace_id)->update(['plan' => $sub->plan_key]);
            }
            UsageProp::forget($sub->workspace_id);
        });
    }

    protected function casts(): array
    {
        return [
            'status' => SubscriptionStatus::class,
            'billing_cycle' => BillingCycle::class,
            'current_period_start' => 'datetime',
            'current_period_end' => 'datetime',
            'ends_at' => 'datetime',
            'trial_ends_at' => 'datetime',
            'grace_ends_at' => 'datetime',
            'ai_replies_quota' => 'integer',
            'credit_balance' => 'integer',
            'overflow_debited' => 'integer',
            'addons' => 'array',
            'billing_details' => 'array',
            'notices' => 'array',
        ];
    }

    /**
     * @return BelongsTo<Plan, $this>
     */
    public function plan(): BelongsTo
    {
        return $this->belongsTo(Plan::class, 'plan_key', 'key');
    }

    public function addon(string $key): int
    {
        return (int) ($this->addons[$key] ?? 0);
    }

    /** Whether the AI may write replies in this state (grace pauses the AI, the inbox keeps working). */
    public function aiActive(): bool
    {
        return in_array($this->status, [SubscriptionStatus::Trialing, SubscriptionStatus::Active, SubscriptionStatus::Free], true);
    }

    public function hasNotice(string $key): bool
    {
        return isset($this->notices[$key]);
    }

    public function markNotice(string $key): void
    {
        $this->notices = [...($this->notices ?? []), $key => now()->toIso8601String()];
    }

    /** Days left in the paid pass (or trial), Dhaka calendar days, never negative. */
    public function daysLeft(): int
    {
        $end = match ($this->status) {
            SubscriptionStatus::Trialing => $this->trial_ends_at,
            SubscriptionStatus::Grace => $this->grace_ends_at,
            SubscriptionStatus::Active => $this->ends_at,
            default => $this->current_period_end,
        } ?? $this->current_period_end;

        return max(0, (int) ceil(now()->diffInSeconds($end, false) / 86400));
    }
}
