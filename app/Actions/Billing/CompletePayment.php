<?php

declare(strict_types=1);

namespace App\Actions\Billing;

use App\Enums\Billing\BillingCycle;
use App\Enums\Billing\BillingPaymentStatus;
use App\Enums\Billing\InvoiceStatus;
use App\Enums\Billing\LedgerType;
use App\Enums\Billing\PaymentGateway;
use App\Enums\Billing\PaymentPurpose;
use App\Events\Billing\OrderAdvancePaid;
use App\Models\Coupon;
use App\Models\Invoice;
use App\Models\Payment;
use App\Models\Plan;
use App\Models\Subscription;
use App\Models\Workspace;
use App\Notifications\Billing\PaymentReceived;
use App\Services\Billing\Entitlements;
use App\Services\Billing\Notifier;
use App\Support\Audit;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\DB;

/**
 * Settles a verified payment exactly once (IPN, redirect and admin "mark paid" may race):
 * plan → pass activated/extended; top-up → credits added to the ledger; order advance → OrderAdvancePaid event.
 * A VAT-inclusive invoice is issued for SaaS payments. Returns the (fresh) payment.
 */
final class CompletePayment
{
    public function __construct(
        private readonly ActivatePlan $activatePlan,
        private readonly LedgerWriter $ledger,
        private readonly Entitlements $entitlements,
    ) {}

    /**
     * @param  array{gateway_trx_id?: string|null, val_id?: string|null, payer_label?: string|null, amount_minor?: int|null, raw_key?: string, raw?: array<string, mixed>, gateway?: PaymentGateway|null, extra_days?: int}  $data
     */
    public function handle(Payment $payment, array $data = []): Payment
    {
        return CurrentWorkspace::runAs($payment->workspace_id, function () use ($payment, $data): Payment {
            $settled = DB::transaction(function () use ($payment, $data): bool {
                /** @var Payment $locked */
                $locked = Payment::query()->whereKey($payment->id)->lockForUpdate()->firstOrFail();

                if ($locked->status === BillingPaymentStatus::Paid || $locked->status === BillingPaymentStatus::Refunded) {
                    return false; // idempotent
                }

                if (isset($data['amount_minor']) && $data['amount_minor'] < $locked->amount_minor) {
                    $locked->forceFill([
                        'status' => BillingPaymentStatus::Failed,
                        'failure_reason' => 'Amount mismatch: '.$data['amount_minor'].' < '.$locked->amount_minor,
                    ]);
                    $locked->pushRaw($data['raw_key'] ?? 'complete', $data['raw'] ?? []);
                    $locked->save();
                    Audit::record('billing.payment_amount_mismatch', $locked, ['received_minor' => $data['amount_minor']]);

                    return false;
                }

                $locked->forceFill(array_filter([
                    'status' => BillingPaymentStatus::Paid,
                    'paid_at' => now(),
                    'gateway' => $data['gateway'] ?? null,
                    'gateway_trx_id' => $data['gateway_trx_id'] ?? null,
                    'val_id' => $data['val_id'] ?? null,
                    'payer_label' => $data['payer_label'] ?? null,
                    'failure_reason' => null,
                ], fn ($v) => $v !== null));
                $locked->failure_reason = null;
                $locked->pushRaw($data['raw_key'] ?? 'complete', $data['raw'] ?? []);
                $locked->save();

                if ($locked->purpose === PaymentPurpose::OrderAdvance) {
                    Audit::record('billing.order_advance_paid', $locked, ['order_id' => $locked->order_id, 'amount_minor' => $locked->amount_minor]);

                    return true;
                }

                /** @var Subscription $sub */
                $sub = Subscription::query()->forWorkspace($locked->workspace_id)->lockForUpdate()->first() ?? $this->entitlements->subscription(CurrentWorkspace::get());
                $sub->last_payment_method = $locked->method?->value;
                $sub->last_payment_label = $locked->payer_label ?? $sub->last_payment_label;

                if ($locked->purpose === PaymentPurpose::Plan) {
                    $plan = Plan::query()->where('key', $locked->plan_key)->firstOrFail();
                    $this->activatePlan->handle($sub, $plan, $locked->billing_cycle ?? BillingCycle::Monthly, (int) ($data['extra_days'] ?? 0));
                    $sub->refresh();
                } else {
                    $sub->save();
                    $this->ledger->write(
                        $sub,
                        LedgerType::Topup,
                        (int) $locked->credits,
                        __('billing.ledger.topup', ['count' => number_format((int) $locked->credits), 'method' => $locked->payer_label ?? $locked->method->value ?? 'manual'], 'bn'),
                        'TOP-'.$locked->tran_id,
                        $locked->id,
                    );
                }

                if ($locked->coupon_id !== null) {
                    Coupon::query()->whereKey($locked->coupon_id)->increment('redemptions');
                }

                $this->issueInvoice($locked, $sub, InvoiceStatus::Paid);

                Audit::record('billing.payment_paid', $locked, ['purpose' => $locked->purpose->value, 'gateway' => $locked->gateway->value, 'amount_minor' => $locked->amount_minor]);

                return true;
            });

            $fresh = $payment->refresh();
            $this->entitlements->flush();

            if ($settled) {
                if ($fresh->purpose === PaymentPurpose::OrderAdvance) {
                    event(new OrderAdvancePaid($fresh));
                } else {
                    $workspace = Workspace::query()->find($fresh->workspace_id);
                    if ($workspace !== null) {
                        Notifier::toManagers($workspace, new PaymentReceived($workspace, $fresh));
                    }
                }
            }

            return $fresh;
        });
    }

    public function issueInvoice(Payment $payment, Subscription $sub, InvoiceStatus $status): Invoice
    {
        if ($payment->invoice()->exists()) {
            /** @var Invoice */
            return $payment->invoice()->first();
        }

        [$subtotal, $vat] = Pricing::splitVat($payment->amount_minor);
        $workspace = Workspace::query()->find($payment->workspace_id);
        $owner = $workspace?->owner;
        $seq = (int) DB::selectOne("SELECT nextval('billing_invoice_number_seq') AS n")->n;
        $issued = now();

        $description = match ($payment->purpose) {
            PaymentPurpose::Plan => __('billing.invoice.plan_line', [
                'plan' => $payment->plan->name ?? ucfirst((string) $payment->plan_key),
                'days' => $payment->billing_cycle === BillingCycle::Annual ? config('billing.annual_days') : config('billing.cycle_days'),
            ], 'bn'),
            default => __('billing.invoice.topup_line', ['count' => number_format((int) $payment->credits)], 'bn'),
        };

        return Invoice::query()->create([
            'workspace_id' => $payment->workspace_id,
            'payment_id' => $payment->id,
            'number' => sprintf('INV-%s-%04d', $issued->copy()->setTimezone('Asia/Dhaka')->format('Y-m'), $seq),
            'status' => $status,
            'description' => $description,
            'period_start' => $payment->purpose === PaymentPurpose::Plan ? $sub->current_period_start : null,
            'period_end' => $payment->purpose === PaymentPurpose::Plan ? $sub->ends_at : null,
            'subtotal_minor' => $subtotal,
            'vat_minor' => $vat,
            'total_minor' => $payment->amount_minor,
            'vat_rate_bp' => (int) config('billing.vat_rate_bp', 1500),
            'buyer' => [
                'name' => $sub->billing_details['name'] ?? $workspace?->name,
                'bin' => $sub->billing_details['bin'] ?? null,
                'address' => $sub->billing_details['address'] ?? null,
                'email' => $sub->billing_details['email'] ?? $owner?->email,
                'contact' => $owner?->name,
            ],
            'seller' => (array) config('billing.seller'),
            'issued_at' => $issued,
        ]);
    }
}
