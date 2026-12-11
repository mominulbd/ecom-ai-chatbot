<?php

declare(strict_types=1);

namespace App\Actions\Billing;

use App\Enums\Billing\BillingCycle;
use App\Enums\Billing\SubscriptionStatus;
use App\Models\Plan;
use App\Models\Subscription;
use App\Services\Billing\Entitlements;

/**
 * Applies a paid pass to a subscription (caller holds the lock):
 * - same plan, still active → the paid-through date is extended (renewal, the AI cycle continues);
 * - otherwise (trial, free, grace, up/downgrade) → a fresh 30-day cycle starts now with the plan's AI replies.
 * Annual = 12 × 30-day cycles paid at once (pay 10, get 12).
 */
final class ActivatePlan
{
    public function __construct(private readonly Entitlements $entitlements) {}

    public function handle(Subscription $sub, Plan $plan, BillingCycle $cycle, int $extraDays = 0): Subscription
    {
        $days = ($cycle === BillingCycle::Annual ? (int) config('billing.annual_days', 360) : (int) config('billing.cycle_days', 30)) + $extraDays;
        $renewal = $sub->status === SubscriptionStatus::Active && $sub->plan_key === $plan->key && $sub->ends_at?->isFuture();

        if ($renewal) {
            $sub->ends_at = $sub->ends_at->copy()->addDays($days);
        } else {
            $now = now();
            $sub->plan_key = $plan->key;
            $sub->current_period_start = $now;
            $sub->current_period_end = $now->copy()->addDays((int) config('billing.cycle_days', 30));
            $sub->ends_at = $now->copy()->addDays($days);
            $sub->ai_replies_quota = $plan->ai_replies;
            $sub->overflow_debited = 0;
        }

        $sub->status = SubscriptionStatus::Active;
        $sub->billing_cycle = $cycle;
        $sub->trial_ends_at = null;
        $sub->grace_ends_at = null;
        $sub->save();

        $this->entitlements->flush();

        return $sub;
    }
}
