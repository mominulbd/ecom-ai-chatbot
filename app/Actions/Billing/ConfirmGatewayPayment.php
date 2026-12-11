<?php

declare(strict_types=1);

namespace App\Actions\Billing;

use App\Enums\Billing\BillingPaymentStatus;
use App\Enums\Billing\PaymentGateway;
use App\Enums\Billing\PaymentPurpose;
use App\Models\Payment;
use App\Models\PaymentSetting;
use App\Services\Payments\Bkash\BkashGateway;
use App\Services\Payments\GatewayException;
use App\Services\Payments\SslCommerz\SslCommerzGateway;
use App\Support\Tenancy\CurrentWorkspace;

/**
 * Verifies a payment with its gateway and settles it (shared by redirects, the SSLCommerz IPN, the bKash
 * callback and the "check status" endpoint). Payments to a merchant (order advance) use the merchant's keys.
 */
final class ConfirmGatewayPayment
{
    public function __construct(private readonly CompletePayment $complete, private readonly FailPayment $fail) {}

    /**
     * SSLCommerz: validate val_id with the validation API (never trust the posted status).
     *
     * @param  array<string, mixed>  $post
     */
    public function sslcommerz(Payment $payment, ?string $valId, string $postedStatus, array $post = []): Payment
    {
        $postedStatus = strtoupper($postedStatus);

        if ($payment->isSettled()) {
            return $payment;
        }

        if ($valId === null || $valId === '' || ! in_array($postedStatus, ['VALID', 'VALIDATED', 'SUCCESS'], true)) {
            $status = $postedStatus === 'CANCELLED' ? BillingPaymentStatus::Cancelled : BillingPaymentStatus::Failed;

            return $this->fail->handle($payment, $status, $post['error'] ?? $postedStatus, self::safe($post), 'ipn');
        }

        try {
            $result = $this->sslGateway($payment)->validate($valId);
        } catch (GatewayException $e) {
            report($e);

            return $payment; // stays pending; the IPN or a status check retries
        }

        if (! $result['valid'] || $result['tran_id'] !== $payment->tran_id) {
            return $this->fail->handle($payment, BillingPaymentStatus::Failed, 'Validation: '.$result['status'], $result['raw'], 'validation');
        }

        $label = match (true) {
            $result['card_no'] !== null && str_contains(strtolower((string) $result['card_type']), 'visa') => 'Visa ••'.substr($result['card_no'], -4),
            $result['card_no'] !== null && str_contains(strtolower((string) $result['card_type']), 'master') => 'Mastercard ••'.substr($result['card_no'], -4),
            $result['card_type'] !== null => (string) preg_replace('/-.*$/', '', $result['card_type']),
            default => null,
        };

        return $this->complete->handle($payment, [
            'gateway_trx_id' => $result['bank_tran_id'],
            'val_id' => $valId,
            'payer_label' => $label,
            'amount_minor' => $result['amount_minor'],
            'raw_key' => 'validation',
            'raw' => $result['raw'],
        ]);
    }

    /** bKash: execute the payment after the payer approved it (falls back to a status query). */
    public function bkash(Payment $payment, string $callbackStatus): Payment
    {
        if ($payment->isSettled()) {
            return $payment;
        }

        if ($callbackStatus !== 'success') {
            return $this->fail->handle(
                $payment,
                $callbackStatus === 'cancel' ? BillingPaymentStatus::Cancelled : BillingPaymentStatus::Failed,
                'bKash '.$callbackStatus,
                ['status' => $callbackStatus],
                'callback',
            );
        }

        $gateway = $this->bkashGateway($payment);

        try {
            $result = $gateway->execute((string) $payment->gateway_ref);
            if (! $result['completed']) {
                // Already executed (e.g. a double callback) or a timeout: ask for the final state.
                $result = $gateway->query((string) $payment->gateway_ref);
            }
        } catch (GatewayException $e) {
            report($e);

            return $payment;
        }

        if (! $result['completed']) {
            return $this->fail->handle($payment, BillingPaymentStatus::Failed, $result['message'] ?? 'bKash not completed', $result['raw'], 'execute');
        }

        return $this->complete->handle($payment, [
            'gateway_trx_id' => $result['trx_id'],
            'payer_label' => 'bKash · '.BkashGateway::maskMsisdn($result['payer']),
            'amount_minor' => $result['amount_minor'],
            'raw_key' => 'execute',
            'raw' => $result['raw'],
        ]);
    }

    /** Re-check a still-pending gateway payment (mobile "payment status" polling). */
    public function refresh(Payment $payment): Payment
    {
        if ($payment->status !== BillingPaymentStatus::Pending || $payment->gateway_ref === null) {
            return $payment;
        }

        if ($payment->gateway === PaymentGateway::Bkash) {
            try {
                $result = $this->bkashGateway($payment)->query($payment->gateway_ref);
            } catch (GatewayException $e) {
                report($e);

                return $payment;
            }

            if ($result['completed']) {
                return $this->complete->handle($payment, [
                    'gateway_trx_id' => $result['trx_id'],
                    'payer_label' => 'bKash · '.BkashGateway::maskMsisdn($result['payer']),
                    'amount_minor' => $result['amount_minor'],
                    'raw_key' => 'query',
                    'raw' => $result['raw'],
                ]);
            }
        }

        return $payment;
    }

    public function sslGateway(Payment $payment): SslCommerzGateway
    {
        return new SslCommerzGateway($this->merchantCredentials($payment, 'sslcommerz'));
    }

    public function bkashGateway(Payment $payment): BkashGateway
    {
        return new BkashGateway($this->merchantCredentials($payment, 'bkash'));
    }

    /**
     * @return array<string, mixed>|null
     */
    private function merchantCredentials(Payment $payment, string $gateway): ?array
    {
        if ($payment->purpose !== PaymentPurpose::OrderAdvance) {
            return null;
        }

        return CurrentWorkspace::runAs($payment->workspace_id, fn () => (PaymentSetting::query()->forWorkspace($payment->workspace_id)->first()->credentials ?? [])[$gateway] ?? null);
    }

    /**
     * @param  array<string, mixed>  $post
     * @return array<string, mixed>
     */
    private static function safe(array $post): array
    {
        return array_diff_key($post, array_flip(['store_passwd', 'verify_sign', 'verify_sign_sha2']));
    }
}
