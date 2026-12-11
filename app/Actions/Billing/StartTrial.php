<?php

declare(strict_types=1);

namespace App\Actions\Billing;

use App\Enums\Billing\BillingCycle;
use App\Enums\Billing\SubscriptionStatus;
use App\Models\Subscription;
use App\Models\Workspace;
use App\Support\Tenancy\CurrentWorkspace;

/**
 * Every new workspace starts a 14-day Growth trial with 500 AI replies (no payment needed).
 * Called from the Workspace `created` listener; idempotent.
 */
final class StartTrial
{
    public function handle(Workspace $workspace): Subscription
    {
        return CurrentWorkspace::runAs($workspace, function () use ($workspace): Subscription {
            $start = $workspace->created_at ?? now();
            $start = $start->isFuture() ? now() : $start;
            $end = $start->copy()->addDays((int) config('billing.trial_days', 14));

            $existing = Subscription::query()->forWorkspace($workspace)->first();
            if ($existing !== null) {
                return $existing;
            }

            /** @var Subscription */
            return Subscription::query()->create([
                'workspace_id' => $workspace->id,
                'plan_key' => (string) config('billing.trial_plan', 'growth'),
                'status' => SubscriptionStatus::Trialing,
                'billing_cycle' => BillingCycle::Monthly,
                'current_period_start' => $start,
                'current_period_end' => $end,
                'trial_ends_at' => $end,
                'ai_replies_quota' => (int) config('billing.trial_ai_replies', 500),
                'billing_details' => ['name' => $workspace->name],
            ]);
        });
    }
}
