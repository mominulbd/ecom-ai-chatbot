<?php

declare(strict_types=1);

namespace App\Actions\Billing;

use App\Enums\Billing\BillingCycle;
use App\Enums\Billing\LedgerType;
use App\Enums\Billing\SubscriptionStatus;
use App\Models\Plan;
use App\Models\Subscription;
use App\Models\Workspace;
use App\Notifications\Billing\PassStatusChanged;
use App\Notifications\Billing\RenewalReminder;
use App\Services\Billing\Entitlements;
use App\Services\Billing\Notifier;
use App\Support\Audit;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Moves one subscription through its lifecycle (run hourly by `billing:lifecycle`):
 *
 *   trialing ──(trial ends)──────────────► free
 *   active ──(paid-through date passes)──► grace (5 days: inbox works, AI pauses) ──► free
 *   active/free ──(30-day cycle ends)────► next cycle (AI quota resets, plan replies never roll over)
 *
 * Also sends T-3 / T-1 / T-0 reminders and the 80% / 100% usage alerts once each, and writes the AI-reply
 * overflow (beyond the plan quota) to the credit ledger when `$settle` is true (daily batch, 11:58 PM).
 */
final class RunLifecycle
{
    public function __construct(private readonly Entitlements $entitlements, private readonly LedgerWriter $ledger) {}

    public function handle(Workspace $workspace, bool $settle = false): Subscription
    {
        return CurrentWorkspace::runAs($workspace, function () use ($workspace, $settle): Subscription {
            $sub = DB::transaction(function () use ($workspace, $settle): Subscription {
                $this->entitlements->flush($workspace);
                /** @var Subscription $sub */
                $sub = Subscription::query()->forWorkspace($workspace)->lockForUpdate()->firstOrFail();
                $now = now();

                if ($settle) {
                    $this->settleOverflow($workspace, $sub);
                }

                if ($sub->status === SubscriptionStatus::Trialing && $sub->trial_ends_at !== null && $sub->trial_ends_at->lte($now)) {
                    $this->settleOverflow($workspace, $sub);
                    $this->toFree($workspace, $sub, 'trial_ended');
                } elseif ($sub->status === SubscriptionStatus::Active && $sub->ends_at !== null && $sub->ends_at->lte($now)) {
                    $this->settleOverflow($workspace, $sub);
                    $sub->status = SubscriptionStatus::Grace;
                    $sub->grace_ends_at = $sub->ends_at->copy()->addDays((int) config('billing.grace_days', 5));
                    $sub->save();
                    Audit::record('billing.pass_grace', $sub, ['plan' => $sub->plan_key, 'grace_ends_at' => $sub->grace_ends_at->toIso8601String()]);
                    Notifier::toManagers($workspace, new PassStatusChanged($workspace, 'grace', $this->date($sub->grace_ends_at)));
                } elseif ($sub->status === SubscriptionStatus::Grace && $sub->grace_ends_at !== null && $sub->grace_ends_at->lte($now)) {
                    $this->toFree($workspace, $sub, 'grace_ended');
                }

                // Roll the 30-day AI cycle while the pass continues (annual or renewed early) and on Free.
                while (in_array($sub->status, [SubscriptionStatus::Active, SubscriptionStatus::Free], true) && $sub->current_period_end->lte($now)) {
                    $this->settleOverflow($workspace, $sub);
                    $sub->current_period_start = $sub->current_period_end->copy();
                    $sub->current_period_end = $sub->current_period_start->copy()->addDays((int) config('billing.cycle_days', 30));
                    $sub->ai_replies_quota = Plan::findByKey($sub->plan_key)->ai_replies ?? $sub->ai_replies_quota;
                    $sub->overflow_debited = 0;
                    $sub->save();
                    $this->entitlements->flush($workspace);
                }

                $this->reminders($workspace, $sub);

                return $sub;
            });

            $this->entitlements->flush($workspace);
            $this->entitlements->sendUsageAlerts($workspace);

            return $sub->refresh();
        });
    }

    /** Write AI-reply overflow (beyond the plan quota) to the credit ledger. */
    public function settleOverflow(Workspace $workspace, Subscription $sub): void
    {
        $this->entitlements->flush($workspace);
        $pending = $this->entitlements->pendingOverflow($workspace);

        if ($pending <= 0) {
            return;
        }

        $debit = min($pending, $sub->credit_balance);
        $sub->overflow_debited += $pending;
        $sub->save();

        if ($debit > 0) {
            $day = now('Asia/Dhaka');
            $this->ledger->write(
                $sub,
                LedgerType::Usage,
                -$debit,
                __('billing.ledger.batch', ['count' => $debit], 'bn'),
                'USG-'.$day->format('Ymd').'-'.$sub->overflow_debited,
            );
        }
    }

    private function toFree(Workspace $workspace, Subscription $sub, string $reason): void
    {
        $free = Plan::findByKey('free');
        $now = now();

        $sub->plan_key = 'free';
        $sub->status = SubscriptionStatus::Free;
        $sub->billing_cycle = BillingCycle::Monthly;
        $sub->current_period_start = $now;
        $sub->current_period_end = $now->copy()->addDays((int) config('billing.cycle_days', 30));
        $sub->ends_at = null;
        $sub->trial_ends_at = null;
        $sub->grace_ends_at = null;
        $sub->ai_replies_quota = $free->ai_replies ?? 100;
        $sub->overflow_debited = 0;
        $sub->save();

        Audit::record('billing.pass_free', $sub, ['reason' => $reason]);
        Notifier::toManagers($workspace, new PassStatusChanged($workspace, 'free', $this->date($now)));
    }

    private function reminders(Workspace $workspace, Subscription $sub): void
    {
        $trial = $sub->status === SubscriptionStatus::Trialing;
        $end = match ($sub->status) {
            SubscriptionStatus::Trialing => $sub->trial_ends_at,
            SubscriptionStatus::Active => $sub->ends_at,
            default => null,
        };

        if ($end === null) {
            return;
        }

        $tz = 'Asia/Dhaka';
        $daysLeft = (int) now($tz)->startOfDay()->diffInDays($end->copy()->setTimezone($tz)->startOfDay(), false);

        if (! in_array($daysLeft, config('billing.reminder_days', [3, 1, 0]), true)) {
            return;
        }

        $key = 'remind_'.$daysLeft.'_'.$end->format('Ymd');
        if ($sub->hasNotice($key)) {
            return;
        }

        $sub->markNotice($key);
        $sub->save();

        $planName = Plan::findByKey($sub->plan_key)->name ?? ucfirst($sub->plan_key);
        Notifier::toManagers($workspace, new RenewalReminder($workspace, $daysLeft, $planName, $this->date($end), $trial));
    }

    private function date(\DateTimeInterface $at): string
    {
        return Carbon::instance($at)->setTimezone('Asia/Dhaka')->format('j M Y');
    }
}
