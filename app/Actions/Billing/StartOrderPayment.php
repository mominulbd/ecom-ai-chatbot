<?php

declare(strict_types=1);

namespace App\Actions\Billing;

use App\Enums\Billing\BillingPaymentStatus;
use App\Enums\Billing\CheckoutMethod;
use App\Exceptions\DomainException;
use App\Models\Payment;
use App\Services\Payments\GatewayException;
use App\Support\Tenancy\CurrentWorkspace;

/** The customer opened an order payment link: start (or reuse) the gateway session with the merchant's keys. */
final class StartOrderPayment
{
    public function __construct(private readonly ConfirmGatewayPayment $confirm) {}

    public function handle(Payment $payment): string
    {
        if ($payment->status !== BillingPaymentStatus::Pending) {
            throw DomainException::make('PAYMENT_NOT_OPEN', __('billing.errors.link_closed'), 410);
        }

        if ($payment->redirect_url !== null && $payment->updated_at->gt(now()->subMinutes(20))) {
            return $payment->redirect_url;
        }

        return CurrentWorkspace::runAs($payment->workspace_id, function () use ($payment): string {
            $order = $payment->order;
            $workspace = CurrentWorkspace::get();

            try {
                if ($payment->method === CheckoutMethod::Bkash) {
                    $session = $this->confirm->bkashGateway($payment)->create(
                        $payment->amount_minor,
                        $payment->tran_id,
                        route('billing.callbacks.bkash', ['payment' => $payment->tran_id]),
                        $order->customer_phone ?? '01',
                    );
                    $payment->forceFill(['gateway_ref' => $session['payment_id'], 'redirect_url' => $session['redirect_url']]);
                    $payment->pushRaw('create', $session['raw']);
                } else {
                    $session = $this->confirm->sslGateway($payment)->initSession([
                        'tran_id' => $payment->tran_id,
                        'amount_minor' => $payment->amount_minor,
                        'success_url' => route('billing.callbacks.sslcommerz', ['result' => 'success']),
                        'fail_url' => route('billing.callbacks.sslcommerz', ['result' => 'fail']),
                        'cancel_url' => route('billing.callbacks.sslcommerz', ['result' => 'cancel']),
                        'ipn_url' => route('billing.callbacks.sslcommerz.ipn'),
                        'customer_name' => $order->customer_name ?? 'Customer',
                        'customer_email' => 'customer@example.com',
                        'customer_phone' => $order->customer_phone ?? '01700000000',
                        'product_name' => $workspace->name.' #'.($order->number ?? ''),
                        'multi_card_name' => 'nagad',
                    ]);
                    $payment->forceFill(['gateway_ref' => $session['session_key'], 'redirect_url' => $session['redirect_url']]);
                    $payment->pushRaw('init', $session['raw']);
                }
            } catch (GatewayException $e) {
                report($e);

                throw DomainException::make('PAYMENT_GATEWAY_UNAVAILABLE', __('billing.errors.gateway_unavailable'), 502);
            }

            $payment->save();

            return (string) $payment->redirect_url;
        });
    }
}
