<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Billing;

use App\Actions\Billing\BuildBillingOverview;
use App\Actions\Billing\ConfirmGatewayPayment;
use App\Actions\Billing\Pricing;
use App\Actions\Billing\StartCheckout;
use App\Actions\Billing\UpdateBillingDetails;
use App\Exceptions\DomainException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Billing\CheckoutRequest;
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
use App\Services\Billing\Entitlements;
use App\Support\Money;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;
use RuntimeException;
use Symfony\Component\HttpFoundation\Response as SymfonyResponse;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Billing pages (Figma 14 Billing): overview, plans, top-up checkout, payment result, credit ledger, invoices.
 */
class BillingController extends Controller
{
    public function overview(Request $request, BuildBillingOverview $overview): Response
    {
        Gate::authorize('billing.manage');
        $ws = CurrentWorkspace::get();

        return Inertia::render('billing/overview', [
            'summary' => BillingSummaryResource::make($ws)->resolve(),
            'overview' => $overview->handle($ws),
            'invoices' => InvoiceResource::collection(Invoice::query()->with('payment')->latest('issued_at')->limit(3)->get()),
            'packs' => self::packs(),
            'pending_payment' => ($pending = Payment::query()->where('status', 'pending_verification')->latest()->first()) ? PaymentResource::make($pending)->resolve() : null,
            'last_failed_payment' => ($failed = Payment::query()->where('status', 'failed')->where('created_at', '>=', now()->subDays(3))->latest()->first()) ? PaymentResource::make($failed)->resolve() : null,
        ]);
    }

    public function plans(Request $request): Response
    {
        Gate::authorize('billing.manage');
        $ws = CurrentWorkspace::get();

        return Inertia::render('billing/plans', [
            'summary' => BillingSummaryResource::make($ws)->resolve(),
            'plans' => PlanResource::collection(Plan::query()->where('is_active', true)->where('is_public', true)->orderBy('sort')->get()),
            'addons' => config('billing.addons'),
        ]);
    }

    /** Checkout for a top-up pack (?credits=) or a plan pass (?plan=&cycle=), with an optional promo code (?coupon=). */
    public function checkout(Request $request, Pricing $pricing): Response
    {
        Gate::authorize('billing.manage');
        $ws = CurrentWorkspace::get();
        $plan = $request->query('plan');
        $data = [
            'purpose' => $plan ? 'plan' : 'topup',
            'plan_key' => $plan,
            'billing_cycle' => $request->query('cycle', 'monthly'),
            'credits' => (int) $request->query('credits', 2500),
            'coupon' => $request->query('coupon'),
        ];

        try {
            $quote = $pricing->quote($data);
        } catch (DomainException) {
            $data = ['purpose' => 'topup', 'credits' => 2500, 'coupon' => $request->query('coupon')];
            $quote = $pricing->quote($data);
        }

        return Inertia::render('billing/checkout', [
            'summary' => BillingSummaryResource::make($ws)->resolve(),
            'packs' => self::packs(),
            'selection' => [
                'purpose' => $quote['purpose'],
                'plan_key' => $quote['plan']?->key,
                'billing_cycle' => $quote['cycle']?->value,
                'credits' => $quote['credits'],
                'coupon' => $data['coupon'] ?? null,
            ],
            'plan' => $quote['plan'] ? PlanResource::make($quote['plan'])->resolve() : null,
            'quote' => self::quoteArray($quote),
            'recent_topups' => PaymentResource::collection(
                Payment::query()->where('purpose', 'topup')->where('status', 'paid')->latest('paid_at')->limit(3)->get()
            ),
            'manual' => config('billing.manual.enabled') ? ['bkash_number' => config('billing.manual.bkash_number')] : null,
        ]);
    }

    public function startCheckout(CheckoutRequest $request, StartCheckout $start): SymfonyResponse
    {
        $payment = $start->handle(CurrentWorkspace::get(), $request->user(), $request->payload());

        if ($payment->redirect_url !== null) {
            return Inertia::location($payment->redirect_url);
        }

        return to_route('billing.payments.show', $payment);
    }

    /** Payment result (redirecting / success / failed / cancelled / pending verification). */
    public function payment(Payment $payment, ConfirmGatewayPayment $confirm): Response
    {
        Gate::authorize('billing.manage');
        $payment = $confirm->refresh($payment)->load('invoice', 'plan');

        return Inertia::render('billing/payment', [
            'payment' => PaymentResource::make($payment)->resolve(),
            'plan' => $payment->plan ? PlanResource::make($payment->plan)->resolve() : null,
            'summary' => BillingSummaryResource::make(CurrentWorkspace::get())->resolve(),
        ]);
    }

    public function ledger(Request $request, Entitlements $entitlements): Response
    {
        Gate::authorize('billing.manage');
        $ws = CurrentWorkspace::get();
        $type = $request->query('type');
        $monthStart = now('Asia/Dhaka')->startOfMonth()->utc();

        $query = CreditLedgerEntry::query()
            ->when($type, fn ($q, $t) => $q->where('type', $t))
            ->latest('occurred_at')->latest('id');

        return Inertia::render('billing/ledger', [
            'summary' => BillingSummaryResource::make($ws)->resolve(),
            'entries' => LedgerEntryResource::collection($query->paginate(8)->withQueryString()),
            'counts' => CreditLedgerEntry::query()->selectRaw('type, count(*) as n')->groupBy('type')->pluck('n', 'type'),
            'month' => [
                'added' => (int) CreditLedgerEntry::query()->where('occurred_at', '>=', $monthStart)->where('delta', '>', 0)->sum('delta'),
                'spent' => (int) CreditLedgerEntry::query()->where('occurred_at', '>=', $monthStart)->where('delta', '<', 0)->sum('delta'),
            ],
            'filters' => ['type' => $type],
        ]);
    }

    public function exportLedger(): StreamedResponse
    {
        Gate::authorize('billing.manage');

        return response()->streamDownload(function (): void {
            $out = fopen('php://output', 'w');
            if ($out === false) {
                throw new RuntimeException('Cannot open the CSV stream.');
            }
            fputcsv($out, ['occurred_at', 'type', 'delta', 'balance_after', 'description', 'reference']);
            CreditLedgerEntry::query()->orderBy('occurred_at')->each(function (CreditLedgerEntry $e) use ($out): void {
                fputcsv($out, [$e->occurred_at->toIso8601String(), $e->type->value, $e->delta, $e->balance_after, $e->description, $e->reference]);
            });
            fclose($out);
        }, 'credit-ledger.csv', ['Content-Type' => 'text/csv']);
    }

    public function invoices(Request $request, Entitlements $entitlements): Response
    {
        Gate::authorize('billing.manage');
        $ws = CurrentWorkspace::get();
        $year = (int) $request->query('year', now('Asia/Dhaka')->year);
        $status = $request->query('status');
        $yearQuery = fn () => Invoice::query()->whereBetween('issued_at', [
            now('Asia/Dhaka')->setYear($year)->startOfYear()->utc(), now('Asia/Dhaka')->setYear($year)->endOfYear()->utc(),
        ]);

        return Inertia::render('billing/invoices', [
            'summary' => BillingSummaryResource::make($ws)->resolve(),
            'invoices' => InvoiceResource::collection(
                $yearQuery()->with('payment')->when($status, fn ($q, $s) => $q->where('status', $s))->latest('issued_at')->paginate(10)->withQueryString()
            ),
            'counts' => $yearQuery()->selectRaw('status, count(*) as n')->groupBy('status')->pluck('n', 'status'),
            'totals' => [
                'paid_minor' => (int) $yearQuery()->where('status', 'paid')->sum('total_minor'),
                'vat_minor' => (int) $yearQuery()->where('status', 'paid')->sum('vat_minor'),
                'paid_count' => $yearQuery()->where('status', 'paid')->count(),
                'failed_count' => $yearQuery()->where('status', 'failed')->count(),
                'refunded_minor' => (int) $yearQuery()->where('status', 'refunded')->sum('total_minor'),
                'refunded_count' => $yearQuery()->where('status', 'refunded')->count(),
            ],
            'years' => Invoice::query()->selectRaw("distinct extract(year from issued_at at time zone 'Asia/Dhaka')::int as y")->pluck('y')->push(now('Asia/Dhaka')->year)->unique()->sortDesc()->values(),
            'filters' => ['year' => $year, 'status' => $status],
        ]);
    }

    public function invoice(Invoice $invoice): Response
    {
        Gate::authorize('billing.manage');

        return Inertia::render('billing/invoice', [
            'invoice' => InvoiceResource::make($invoice->load('payment'))->resolve(),
            'summary' => BillingSummaryResource::make(CurrentWorkspace::get())->resolve(),
            'amount_in_words' => self::inWords($invoice->total_minor),
        ]);
    }

    public function updateDetails(UpdateBillingDetailsRequest $request, UpdateBillingDetails $update): RedirectResponse
    {
        $update->handle(CurrentWorkspace::get(), $request->validated());

        return back()->with('toast', __('billing.toasts.details_saved'));
    }

    public function whatsappFees(): Response
    {
        Gate::authorize('billing.manage');

        return Inertia::render('billing/whatsapp-fees', [
            'summary' => BillingSummaryResource::make(CurrentWorkspace::get())->resolve(),
        ]);
    }

    /**
     * @return list<array{credits: int, price_minor: int, per_reply_minor: float, saving_percent: int, badge: string|null}>
     */
    public static function packs(): array
    {
        $base = null;
        $out = [];
        foreach (config('billing.topup_packs') as $pack) {
            $per = $pack['price_minor'] / $pack['credits'];
            $base ??= $per;
            $out[] = [
                'credits' => (int) $pack['credits'],
                'price_minor' => (int) $pack['price_minor'],
                'per_reply_minor' => round($per, 2),
                'saving_percent' => (int) round((1 - $per / $base) * 100),
                'badge' => $pack['badge'] ?? null,
            ];
        }

        return $out;
    }

    /**
     * @param  array<string, mixed>  $quote
     * @return array<string, mixed>
     */
    public static function quoteArray(array $quote): array
    {
        return [
            'description' => $quote['description'],
            'list_minor' => $quote['list_minor'],
            'discount_minor' => $quote['discount_minor'],
            'total_minor' => $quote['total_minor'],
            'subtotal_minor' => $quote['subtotal_minor'],
            'vat_minor' => $quote['vat_minor'],
            'coupon_status' => $quote['coupon_status'],
            'total_formatted' => Money::format($quote['total_minor']),
        ];
    }

    /** Bangla amount in words for invoices ("দুই হাজার চারশত নিরানব্বই টাকা মাত্র"). */
    public static function inWords(int $minor): string
    {
        $formatter = new \NumberFormatter('bn', \NumberFormatter::SPELLOUT);
        $taka = intdiv($minor, 100);

        return trim((string) $formatter->format($taka)).' টাকা মাত্র';
    }
}
