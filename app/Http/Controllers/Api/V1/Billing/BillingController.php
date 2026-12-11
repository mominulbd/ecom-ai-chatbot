<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Billing;

use App\Actions\Billing\ConfirmGatewayPayment;
use App\Actions\Billing\Pricing;
use App\Actions\Billing\StartCheckout;
use App\Actions\Billing\UpdateBillingDetails;
use App\Http\Controllers\Controller;
use App\Http\Controllers\Web\Billing\BillingController as WebBilling;
use App\Http\Requests\Billing\CheckoutRequest;
use App\Http\Requests\Billing\QuoteRequest;
use App\Http\Requests\Billing\UpdateBillingDetailsRequest;
use App\Http\Resources\Billing\BillingSummaryResource;
use App\Http\Resources\Billing\InvoiceResource;
use App\Http\Resources\Billing\LedgerEntryResource;
use App\Http\Resources\Billing\PaymentResource;
use App\Http\Resources\Billing\PlanResource;
use App\Models\CreditLedgerEntry;
use App\Models\Invoice;
use App\Models\Payment;
use App\Models\Plan;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Gate;

/**
 * @tags Billing
 */
class BillingController extends Controller
{
    /**
     * Plan, pass and usage
     *
     * Current plan, pass status (trialing | active | grace | free), AI-reply quota left, top-up credits,
     * usage meters (seats, channels, products, knowledge files) and entitlement flags. Any member may read it.
     */
    public function summary(): BillingSummaryResource
    {
        return BillingSummaryResource::make(CurrentWorkspace::get());
    }

    /**
     * List plans
     *
     * Public plans with VAT-inclusive prices per 30-day pass and annual (pay 10, get 12) prices.
     */
    public function plans(): AnonymousResourceCollection
    {
        return PlanResource::collection(Plan::query()->where('is_active', true)->where('is_public', true)->orderBy('sort')->get());
    }

    /**
     * Top-up packs
     *
     * @response array{data: list<array{credits: int, price_minor: int, per_reply_minor: float, saving_percent: int, badge: string|null}>}
     */
    public function packs(): JsonResponse
    {
        return response()->json(['data' => WebBilling::packs()]);
    }

    /**
     * Price a checkout
     *
     * VAT split and promo-code check without starting a payment.
     *
     * @response array{data: array{description: string, list_minor: int, discount_minor: int, total_minor: int, subtotal_minor: int, vat_minor: int, coupon_status: string|null, total_formatted: string}}
     */
    public function quote(QuoteRequest $request, Pricing $pricing): JsonResponse
    {
        return response()->json(['data' => WebBilling::quoteArray($pricing->quote($request->payload()))]);
    }

    /**
     * Start checkout
     *
     * Creates a pending payment. Open `data.redirect_url` (bKash or SSLCommerz page) in a browser/webview, then
     * poll `GET /billing/payments/{id}`. `method=manual` records a bKash TrxID for admin verification (pilot).
     */
    public function checkout(CheckoutRequest $request, StartCheckout $start): JsonResponse
    {
        $payment = $start->handle(CurrentWorkspace::get(), $request->user(), $request->payload());

        return PaymentResource::make($payment)->response()->setStatusCode(201);
    }

    /**
     * List payments
     */
    public function payments(Request $request): AnonymousResourceCollection
    {
        Gate::authorize('billing.manage');

        return PaymentResource::collection(
            Payment::query()->whereIn('purpose', ['plan', 'topup'])->latest()->latest('id')
                ->cursorPaginate(min((int) $request->query('per_page', 30), 100))
        );
    }

    /**
     * Payment status
     *
     * Re-checks a pending bKash payment with the gateway before answering.
     */
    public function payment(Payment $payment, ConfirmGatewayPayment $confirm): PaymentResource
    {
        Gate::authorize('billing.manage');

        return PaymentResource::make($confirm->refresh($payment)->load('invoice'));
    }

    /**
     * List invoices
     */
    public function invoices(Request $request): AnonymousResourceCollection
    {
        Gate::authorize('billing.manage');

        return InvoiceResource::collection(
            Invoice::query()->with('payment')->when($request->query('status'), fn ($q, $s) => $q->where('status', $s))
                ->latest('issued_at')->latest('id')
                ->cursorPaginate(min((int) $request->query('per_page', 30), 100))
        );
    }

    /**
     * Show an invoice
     */
    public function invoice(Invoice $invoice): InvoiceResource
    {
        Gate::authorize('billing.manage');

        return InvoiceResource::make($invoice->load('payment'));
    }

    /**
     * Credit ledger
     *
     * Top-up credit movements. Filter with `?type=topup|usage|voice|adjustment|plan_grant`.
     */
    public function ledger(Request $request): AnonymousResourceCollection
    {
        Gate::authorize('billing.manage');

        return LedgerEntryResource::collection(
            CreditLedgerEntry::query()->when($request->query('type'), fn ($q, $t) => $q->where('type', $t))
                ->latest('occurred_at')->latest('id')
                ->cursorPaginate(min((int) $request->query('per_page', 30), 100))
        );
    }

    /**
     * Update invoice tax details
     *
     * @response array{data: array{name?: string|null, bin?: string|null, address?: string|null, email?: string|null}}
     */
    public function updateDetails(UpdateBillingDetailsRequest $request, UpdateBillingDetails $update): JsonResponse
    {
        return response()->json(['data' => $update->handle(CurrentWorkspace::get(), $request->validated())]);
    }
}
