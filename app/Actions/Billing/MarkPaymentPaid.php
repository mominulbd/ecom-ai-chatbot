<?php

declare(strict_types=1);

namespace App\Actions\Billing;

use App\Enums\ActorType;
use App\Enums\Billing\PaymentGateway;
use App\Exceptions\DomainException;
use App\Models\Payment;
use App\Support\Audit;

/** Platform admin confirms a manual (pilot) payment after checking the TrxID. Audited. */
final class MarkPaymentPaid
{
    public function __construct(private readonly CompletePayment $complete) {}

    public function handle(Payment $payment, ?string $trxId = null, ?string $note = null): Payment
    {
        if ($payment->isSettled()) {
            throw DomainException::make('PAYMENT_ALREADY_SETTLED', __('billing.errors.already_settled'), 409);
        }

        $paid = $this->complete->handle($payment, [
            'gateway' => PaymentGateway::Manual,
            'gateway_trx_id' => $trxId ?: $payment->gateway_trx_id,
            'raw_key' => 'manual',
            'raw' => ['note' => $note, 'by' => auth()->id()],
        ]);

        Audit::record('admin.billing.payment_marked_paid', $paid, ['trx_id' => $trxId, 'amount_minor' => $paid->amount_minor], reason: $note, actor: ActorType::PlatformAdmin, workspaceId: $paid->workspace_id);

        return $paid;
    }
}
