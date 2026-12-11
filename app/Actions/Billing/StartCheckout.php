<?php

declare(strict_types=1);

namespace App\Actions\Billing;

use App\Enums\Billing\BillingPaymentStatus;
use App\Enums\Billing\CheckoutMethod;
use App\Enums\Billing\PaymentGateway;
use App\Enums\Billing\PaymentPurpose;
use App\Exceptions\DomainException;
use App\Models\Payment;
use App\Models\User;
use App\Models\Workspace;
use App\Services\Payments\Bkash\BkashGateway;
use App\Services\Payments\GatewayException;
use App\Services\Payments\SslCommerz\SslCommerzGateway;
use App\Support\Audit;
use Illuminate\Support\Str;

/**
 * Starts a SaaS checkout (plan pass or top-up): creates a pending Payment and a gateway session.
 * bKash → bKash Tokenized Checkout; Nagad / card / Rocket → SSLCommerz hosted page (preset to that method);
 * manual → pending verification with the payer's TrxID (pilot), confirmed by a platform admin.
 */
final class StartCheckout
{
    public function __construct(private readonly Pricing $pricing) {}

    /**
     * @param  array{purpose: string, plan_key?: string|null, billing_cycle?: string|null, credits?: int|null, method: string, coupon?: string|null, trx_id?: string|null, payer_number?: string|null, bin?: string|null}  $data
     */
    public function handle(Workspace $workspace, User $actor, array $data): Payment
    {
        $quote = $this->pricing->quote($data);
        $method = CheckoutMethod::from($data['method']);

        if ($quote['coupon_status'] === 'invalid') {
            throw DomainException::make('INVALID_COUPON', __('billing.errors.invalid_coupon'), 422);
        }

        if (! empty($data['bin'])) {
            app(UpdateBillingDetails::class)->handle($workspace, ['bin' => $data['bin']]);
        }

        $payment = Payment::query()->create([
            'purpose' => PaymentPurpose::from($data['purpose']),
            'gateway' => match ($method) {
                CheckoutMethod::Bkash => PaymentGateway::Bkash,
                CheckoutMethod::Manual => PaymentGateway::Manual,
                default => PaymentGateway::SslCommerz,
            },
            'method' => $method,
            'status' => BillingPaymentStatus::Pending,
            'amount_minor' => $quote['total_minor'],
            'discount_minor' => $quote['discount_minor'],
            'plan_key' => $quote['plan']?->key,
            'billing_cycle' => $quote['cycle'],
            'credits' => $quote['credits'],
            'coupon_id' => $quote['coupon']?->id,
            'tran_id' => self::newTranId(),
            'created_by_user_id' => $actor->id,
        ]);

        Audit::record('billing.checkout_started', $payment, ['purpose' => $data['purpose'], 'method' => $method->value, 'amount_minor' => $payment->amount_minor]);

        if ($method === CheckoutMethod::Manual) {
            if (! config('billing.manual.enabled')) {
                throw DomainException::make('MANUAL_PAYMENTS_DISABLED', __('billing.errors.manual_disabled'), 422);
            }
            $payment->forceFill([
                'status' => BillingPaymentStatus::PendingVerification,
                'gateway_trx_id' => $data['trx_id'] ?? null,
                'payer_label' => ! empty($data['payer_number']) ? 'bKash · '.BkashGateway::maskMsisdn((string) $data['payer_number']) : null,
            ])->save();

            return $payment;
        }

        try {
            if ($method === CheckoutMethod::Bkash) {
                $session = (new BkashGateway)->create(
                    $payment->amount_minor,
                    $payment->tran_id,
                    route('billing.callbacks.bkash', ['payment' => $payment->tran_id]),
                );
                $payment->forceFill(['gateway_ref' => $session['payment_id'], 'redirect_url' => $session['redirect_url']]);
                $payment->pushRaw('create', $session['raw']);
            } else {
                $session = (new SslCommerzGateway)->initSession([
                    'tran_id' => $payment->tran_id,
                    'amount_minor' => $payment->amount_minor,
                    'success_url' => route('billing.callbacks.sslcommerz', ['result' => 'success']),
                    'fail_url' => route('billing.callbacks.sslcommerz', ['result' => 'fail']),
                    'cancel_url' => route('billing.callbacks.sslcommerz', ['result' => 'cancel']),
                    'ipn_url' => route('billing.callbacks.sslcommerz.ipn'),
                    'customer_name' => $workspace->name,
                    'customer_email' => $actor->email,
                    'customer_phone' => $workspace->phone ?? '01700000000',
                    'product_name' => $quote['description'],
                    'multi_card_name' => SslCommerzGateway::cardsFor($method->value),
                    'value_a' => $workspace->id,
                ]);
                $payment->forceFill(['gateway_ref' => $session['session_key'], 'redirect_url' => $session['redirect_url']]);
                $payment->pushRaw('init', $session['raw']);
            }
        } catch (GatewayException $e) {
            report($e);
            $payment->forceFill(['status' => BillingPaymentStatus::Failed, 'failure_reason' => $e->getMessage()])->save();

            throw DomainException::make('PAYMENT_GATEWAY_UNAVAILABLE', __('billing.errors.gateway_unavailable'), 502);
        }

        $payment->save();

        return $payment;
    }

    public static function newTranId(): string
    {
        return 'EAC'.now('Asia/Dhaka')->format('ymd').Str::upper(Str::random(10));
    }
}
