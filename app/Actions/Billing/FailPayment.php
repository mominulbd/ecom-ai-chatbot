<?php

declare(strict_types=1);

namespace App\Actions\Billing;

use App\Enums\Billing\BillingPaymentStatus;
use App\Enums\Billing\InvoiceStatus;
use App\Enums\Billing\PaymentPurpose;
use App\Models\Payment;
use App\Models\Subscription;
use App\Support\Audit;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\DB;

/**
 * Marks a pending payment failed or cancelled (never overrides a settled one). Failed SaaS payments get a
 * "failed" row in the invoice list (no PDF), as on Figma.
 */
final class FailPayment
{
    public function __construct(private readonly CompletePayment $complete) {}

    /**
     * @param  array<string, mixed>  $raw
     */
    public function handle(Payment $payment, BillingPaymentStatus $status, ?string $reason = null, array $raw = [], string $rawKey = 'fail'): Payment
    {
        return CurrentWorkspace::runAs($payment->workspace_id, function () use ($payment, $status, $reason, $raw, $rawKey): Payment {
            DB::transaction(function () use ($payment, $status, $reason, $raw, $rawKey): void {
                /** @var Payment $locked */
                $locked = Payment::query()->whereKey($payment->id)->lockForUpdate()->firstOrFail();

                if (! in_array($locked->status, [BillingPaymentStatus::Pending, BillingPaymentStatus::PendingVerification], true)) {
                    return;
                }

                $locked->forceFill(['status' => $status, 'failure_reason' => $reason]);
                $locked->pushRaw($rawKey, $raw);
                $locked->save();

                if ($status === BillingPaymentStatus::Failed && $locked->purpose !== PaymentPurpose::OrderAdvance) {
                    $sub = Subscription::query()->forWorkspace($locked->workspace_id)->first();
                    if ($sub !== null) {
                        $invoice = $this->complete->issueInvoice($locked, $sub, InvoiceStatus::Failed);
                        $invoice->forceFill(['status' => InvoiceStatus::Failed])->save();
                    }
                }

                Audit::record('billing.payment_'.$status->value, $locked, ['reason' => $reason]);
            });

            return $payment->refresh();
        });
    }
}
