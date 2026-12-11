<?php

declare(strict_types=1);

namespace App\Actions\Billing;

use App\Enums\Billing\BillingPaymentStatus;
use App\Enums\Billing\CheckoutMethod;
use App\Enums\Billing\PaymentGateway;
use App\Enums\Billing\PaymentPurpose;
use App\Exceptions\DomainException;
use App\Models\Order;
use App\Models\Payment;
use App\Models\PaymentSetting;
use App\Support\Audit;

/**
 * Creates an advance-payment link for an order (paid by the customer to the merchant): the amount follows the
 * workspace's advance rule (delivery charge / 10% / full) unless given. The link is our short URL
 * (/pay/{tran_id}); the gateway session (merchant bKash, or SSLCommerz for Nagad) starts when the customer opens it.
 */
final class CreateOrderPaymentLink
{
    public function handle(Order $order, ?int $amountMinor = null, string $method = 'bkash'): Payment
    {
        $settings = PaymentSetting::current();
        $method = CheckoutMethod::tryFrom($method) ?? CheckoutMethod::Bkash;

        if (! in_array($method, [CheckoutMethod::Bkash, CheckoutMethod::Nagad], true) || ! $settings->methodEnabled($method->value)) {
            throw DomainException::make('PAYMENT_METHOD_DISABLED', __('billing.errors.method_disabled'), 422);
        }

        $amountMinor ??= match ($settings->resolvedRules()['advance_amount']) {
            'percent_10' => (int) ceil($order->total_minor / 10),
            'full' => (int) $order->total_minor,
            default => (int) $order->delivery_charge_minor,
        };

        if ($amountMinor <= 0 || $amountMinor > (int) $order->total_minor) {
            throw DomainException::make('INVALID_ADVANCE_AMOUNT', __('billing.errors.invalid_advance'), 422);
        }

        // Reuse an open link for the same order and amount.
        $existing = Payment::query()
            ->where('order_id', $order->id)
            ->where('purpose', PaymentPurpose::OrderAdvance)
            ->where('status', BillingPaymentStatus::Pending)
            ->where('amount_minor', $amountMinor)
            ->where('method', $method)
            ->first();

        if ($existing !== null) {
            return $existing;
        }

        $payment = Payment::query()->create([
            'purpose' => PaymentPurpose::OrderAdvance,
            'gateway' => $method === CheckoutMethod::Bkash ? PaymentGateway::Bkash : PaymentGateway::SslCommerz,
            'method' => $method,
            'status' => BillingPaymentStatus::Pending,
            'amount_minor' => $amountMinor,
            'order_id' => $order->id,
            'tran_id' => StartCheckout::newTranId(),
            'created_by_user_id' => auth()->id(),
        ]);

        Audit::record('billing.order_payment_link_created', $payment, ['order_id' => $order->id, 'amount_minor' => $amountMinor, 'method' => $method->value]);

        return $payment;
    }

    public static function url(Payment $payment): string
    {
        return route('billing.pay.show', ['tranId' => $payment->tran_id]);
    }
}
