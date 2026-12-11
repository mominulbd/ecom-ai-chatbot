<?php

declare(strict_types=1);

namespace App\Actions\Billing;

use App\Enums\ActorType;
use App\Enums\Billing\BillingCycle;
use App\Enums\Billing\BillingPaymentStatus;
use App\Enums\Billing\LedgerType;
use App\Enums\Billing\PaymentGateway;
use App\Enums\Billing\PaymentPurpose;
use App\Enums\Billing\SubscriptionStatus;
use App\Models\Payment;
use App\Models\Plan;
use App\Models\Subscription;
use App\Models\User;
use App\Models\Workspace;
use App\Services\Billing\Entitlements;
use App\Support\Audit;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\DB;

/**
 * Admin console operations on a workspace's pass. Every change is audited with the reason.
 *
 * - change_plan: switch plan now (new 30-day cycle, quota of the plan), status active (or free for "free")
 * - extend: add N days to the paid-through date (or trial end)
 * - comp: give N free days on a plan (active pass without payment)
 * - credits: add/remove top-up credits
 * - manual_payment: record a manual payment (pending verification) for the pilot
 */
final class AdminUpdateSubscription
{
    public function __construct(
        private readonly ActivatePlan $activatePlan,
        private readonly LedgerWriter $ledger,
        private readonly Entitlements $entitlements,
    ) {}

    /**
     * @param  array{action: string, plan_key?: string|null, days?: int|null, credits?: int|null, amount_minor?: int|null, trx_id?: string|null, billing_cycle?: string|null, reason?: string|null}  $data
     */
    public function handle(Workspace $workspace, User $admin, array $data): Subscription
    {
        $reason = $data['reason'] ?? null;

        return CurrentWorkspace::runAs($workspace, function () use ($workspace, $admin, $data, $reason): Subscription {
            $sub = DB::transaction(function () use ($workspace, $admin, $data, $reason): Subscription {
                $this->entitlements->subscription($workspace);
                /** @var Subscription $sub */
                $sub = Subscription::query()->forWorkspace($workspace)->lockForUpdate()->firstOrFail();
                $before = ['plan' => $sub->plan_key, 'status' => $sub->status->value, 'ends_at' => $sub->ends_at?->toIso8601String()];

                switch ($data['action']) {
                    case 'change_plan':
                        $plan = Plan::query()->where('key', $data['plan_key'] ?? null)->firstOrFail();
                        if ($plan->isFree()) {
                            $sub->forceFill([
                                'plan_key' => 'free', 'status' => SubscriptionStatus::Free, 'ends_at' => null, 'trial_ends_at' => null,
                                'grace_ends_at' => null, 'ai_replies_quota' => $plan->ai_replies, 'current_period_start' => now(),
                                'current_period_end' => now()->addDays((int) config('billing.cycle_days')), 'overflow_debited' => 0,
                            ])->save();
                        } else {
                            $this->activatePlan->handle($sub, $plan, BillingCycle::tryFrom((string) ($data['billing_cycle'] ?? '')) ?? BillingCycle::Monthly);
                        }
                        break;

                    case 'extend':
                        $days = (int) ($data['days'] ?? 0);
                        if ($sub->status === SubscriptionStatus::Trialing && $sub->trial_ends_at) {
                            $sub->trial_ends_at = $sub->trial_ends_at->copy()->addDays($days);
                            $sub->current_period_end = $sub->trial_ends_at->copy();
                        } elseif ($sub->status === SubscriptionStatus::Grace) {
                            $sub->status = SubscriptionStatus::Active;
                            $sub->ends_at = now()->addDays($days);
                            $sub->grace_ends_at = null;
                        } elseif ($sub->ends_at !== null) {
                            $sub->ends_at = $sub->ends_at->copy()->addDays($days);
                        }
                        $sub->save();
                        break;

                    case 'comp':
                        $plan = Plan::query()->where('key', $data['plan_key'] ?? $sub->plan_key)->firstOrFail();
                        $days = (int) ($data['days'] ?? 0);
                        $this->activatePlan->handle($sub, $plan, BillingCycle::Monthly, $days - (int) config('billing.cycle_days'));
                        break;

                    case 'credits':
                        $this->ledger->write($sub, LedgerType::Adjustment, (int) ($data['credits'] ?? 0), $reason ?: __('billing.ledger.adjustment', [], 'bn'), 'ADJ-'.now()->format('YmdHisv'), actorId: $admin->id);
                        break;

                    case 'manual_payment':
                        $plan = Plan::query()->where('key', $data['plan_key'] ?? $sub->plan_key)->first();
                        Payment::query()->create([
                            'purpose' => PaymentPurpose::Plan,
                            'gateway' => PaymentGateway::Manual,
                            'method' => 'bkash',
                            'status' => BillingPaymentStatus::PendingVerification,
                            'amount_minor' => (int) ($data['amount_minor'] ?? $plan->price_minor ?? 0),
                            'plan_key' => $plan?->key,
                            'billing_cycle' => BillingCycle::tryFrom((string) ($data['billing_cycle'] ?? '')) ?? BillingCycle::Monthly,
                            'tran_id' => StartCheckout::newTranId(),
                            'gateway_trx_id' => $data['trx_id'] ?? null,
                            'created_by_user_id' => $admin->id,
                        ]);
                        break;
                }

                Audit::record('admin.billing.'.$data['action'], $sub, [
                    'before' => $before,
                    'plan_key' => $data['plan_key'] ?? null,
                    'days' => $data['days'] ?? null,
                    'credits' => $data['credits'] ?? null,
                    'amount_minor' => $data['amount_minor'] ?? null,
                ], reason: $reason, actor: ActorType::PlatformAdmin, workspaceId: $workspace->id);

                return $sub;
            });

            $this->entitlements->flush($workspace);

            return $sub->refresh();
        });
    }
}
