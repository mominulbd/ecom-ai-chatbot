<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Billing;

use App\Actions\Billing\ConfirmGatewayPayment;
use App\Actions\Billing\StartOrderPayment;
use App\Enums\Billing\PaymentPurpose;
use App\Exceptions\DomainException;
use App\Http\Controllers\Controller;
use App\Models\Payment;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Public gateway endpoints (no session auth, no CSRF): bKash callback, SSLCommerz success/fail/cancel
 * redirects and IPN, and the customer-facing order payment link (/pay/{tran_id}).
 * Payments are looked up by our tran_id / the gateway reference and always verified with the gateway.
 */
class PaymentCallbackController extends Controller
{
    /** bKash redirects the payer here: ?paymentID=…&status=success|failure|cancel */
    public function bkash(Request $request, string $payment, ConfirmGatewayPayment $confirm): RedirectResponse
    {
        $model = self::find($payment);
        abort_if($model === null || ($request->query('paymentID') && $request->query('paymentID') !== $model->gateway_ref), 404);

        $model = $confirm->bkash($model, (string) $request->query('status', 'failure'));

        return $this->afterPayment($model);
    }

    /** SSLCommerz posts the payer back here (success | fail | cancel). */
    public function sslcommerz(Request $request, string $result, ConfirmGatewayPayment $confirm): RedirectResponse
    {
        $model = self::find((string) $request->input('tran_id'));
        abort_if($model === null, 404);

        $status = match ($result) {
            'success' => (string) $request->input('status', 'VALID'),
            'cancel' => 'CANCELLED',
            default => 'FAILED',
        };

        $model = $confirm->sslcommerz($model, $request->input('val_id'), $status, $request->except(['store_passwd']));

        return $this->afterPayment($model);
    }

    /** SSLCommerz IPN (server to server). Idempotent; always answers 200 for known transactions. */
    public function ipn(Request $request, ConfirmGatewayPayment $confirm): JsonResponse
    {
        $model = self::find((string) $request->input('tran_id'));

        if ($model === null) {
            return response()->json(['message' => 'Unknown transaction', 'code' => 'NOT_FOUND'], 404);
        }

        $gateway = $confirm->sslGateway($model);
        if ($request->filled('verify_sign') && ! $gateway->verifySignature($request->all())) {
            return response()->json(['message' => 'Invalid signature', 'code' => 'INVALID_SIGNATURE'], 400);
        }

        $model = $confirm->sslcommerz($model, $request->input('val_id'), (string) $request->input('status', 'FAILED'), $request->except(['store_passwd']));

        return response()->json(['status' => $model->status->value]);
    }

    /** Customer opens an order advance-payment link → redirect to the gateway. */
    public function pay(string $tranId, StartOrderPayment $start): RedirectResponse|Response
    {
        $payment = self::find($tranId);
        abort_if($payment === null || $payment->purpose !== PaymentPurpose::OrderAdvance, 404);

        if ($payment->isSettled()) {
            return redirect()->route('billing.pay.done', ['tranId' => $tranId]);
        }

        try {
            return redirect()->away($start->handle($payment));
        } catch (DomainException) {
            return redirect()->route('billing.pay.done', ['tranId' => $tranId]);
        }
    }

    /** Customer-facing result page for an order payment. */
    public function done(string $tranId): Response
    {
        $payment = self::find($tranId);
        abort_if($payment === null || $payment->purpose !== PaymentPurpose::OrderAdvance, 404);

        [$shop, $number] = CurrentWorkspace::runAs($payment->workspace_id, fn ($ws) => [$ws->name, $payment->order?->number]);

        return Inertia::render('billing/pay-result', [
            'status' => $payment->status->value,
            'amount_minor' => $payment->amount_minor,
            'shop' => $shop,
            'order_number' => $number,
            'trx_id' => $payment->gateway_trx_id,
        ]);
    }

    private function afterPayment(Payment $payment): RedirectResponse
    {
        if ($payment->purpose === PaymentPurpose::OrderAdvance) {
            return redirect()->route('billing.pay.done', ['tranId' => $payment->tran_id]);
        }

        return redirect()->route('billing.payments.show', $payment);
    }

    private static function find(string $tranId): ?Payment
    {
        if ($tranId === '') {
            return null;
        }

        /** @var Payment|null */
        return CurrentWorkspace::bypass(fn () => Payment::query()->where('tran_id', $tranId)->first());
    }
}
