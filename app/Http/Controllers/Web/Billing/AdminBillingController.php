<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Billing;

use App\Actions\Billing\AdminUpdateSubscription;
use App\Actions\Billing\MarkPaymentPaid;
use App\Enums\ActorType;
use App\Http\Controllers\Controller;
use App\Http\Requests\Billing\AdminMarkPaidRequest;
use App\Http\Requests\Billing\AdminPlanRequest;
use App\Http\Requests\Billing\AdminSubscriptionRequest;
use App\Http\Resources\Billing\BillingSummaryResource;
use App\Http\Resources\Billing\PaymentResource;
use App\Http\Resources\Billing\PlanResource;
use App\Models\Payment;
use App\Models\Plan;
use App\Models\Subscription;
use App\Models\Workspace;
use App\Support\Audit;
use App\Support\Money;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Admin console → Revenue (plans, subscriptions, payments) and the tenant-detail subscription card.
 * Runs with the tenant scope bypassed (admin middleware); every query names its workspace explicitly.
 */
class AdminBillingController extends Controller
{
    public function index(Request $request): Response
    {
        $tab = in_array($request->query('tab'), ['plans', 'subscriptions', 'payments'], true) ? $request->query('tab') : 'payments';
        $status = $request->query('status');

        $payments = Payment::query()
            ->with('workspace:id,name,slug')
            ->whereIn('purpose', ['plan', 'topup'])
            ->when($status, fn ($q, $s) => $q->where('status', $s))
            ->latest()
            ->paginate(20, pageName: 'payments_page')
            ->withQueryString()
            ->through(fn (Payment $p) => [...PaymentResource::make($p)->resolve($request), 'workspace' => ['id' => $p->workspace_id, 'name' => $p->workspace?->name]]);

        $subscriptions = Subscription::query()
            ->with('workspace:id,name,slug')
            ->orderBy('current_period_end')
            ->paginate(20, pageName: 'subs_page')
            ->withQueryString()
            ->through(fn (Subscription $s) => [
                'id' => $s->id,
                'workspace' => ['id' => $s->workspace_id, 'name' => $s->workspace?->name],
                'plan_key' => $s->plan_key,
                'status' => $s->status->value,
                'ends_at' => ($s->ends_at ?? $s->trial_ends_at ?? $s->grace_ends_at)?->toIso8601String(),
                'ai_replies_quota' => $s->ai_replies_quota,
                'credit_balance' => $s->credit_balance,
                'days_left' => $s->daysLeft(),
            ]);

        $paidThisMonth = Payment::query()->where('status', 'paid')->whereIn('purpose', ['plan', 'topup'])
            ->where('paid_at', '>=', now('Asia/Dhaka')->startOfMonth()->utc());

        return Inertia::render('admin/billing/index', [
            'tab' => $tab,
            'plans' => PlanResource::collection(Plan::query()->orderBy('sort')->get()),
            'payments' => $payments,
            'subscriptions' => $subscriptions,
            'stats' => [
                'revenue_month_minor' => (int) (clone $paidThisMonth)->sum('amount_minor'),
                'revenue_month_formatted' => Money::format((int) (clone $paidThisMonth)->sum('amount_minor'), 'en'),
                'paid_count' => (clone $paidThisMonth)->count(),
                'pending_verification' => Payment::query()->where('status', 'pending_verification')->count(),
                'active' => Subscription::query()->where('status', 'active')->count(),
                'trialing' => Subscription::query()->where('status', 'trialing')->count(),
                'grace' => Subscription::query()->where('status', 'grace')->count(),
                'free' => Subscription::query()->where('status', 'free')->count(),
            ],
            'filters' => ['status' => $status],
        ]);
    }

    public function updatePlan(AdminPlanRequest $request, Plan $plan): RedirectResponse
    {
        $before = $plan->only(['price_minor', 'annual_price_minor', 'ai_replies', 'limits', 'is_active', 'is_public']);
        $data = $request->safe()->except('reason');
        if (isset($data['limits'])) {
            $data['limits'] = array_merge($plan->limits ?? [], $data['limits']);
        }
        $plan->fill($data)->save();

        Audit::record('admin.billing.plan_updated', $plan, ['before' => $before, 'after' => $plan->only(array_keys($before))], reason: $request->validated('reason'), actor: ActorType::PlatformAdmin);

        return back()->with('toast', 'Plan updated');
    }

    /** JSON for the tenant-detail subscription card (`@/components/billing/admin-subscription-card`). */
    public function showWorkspace(Request $request, Workspace $workspace): JsonResponse
    {
        return response()->json($this->workspacePayload($request, $workspace));
    }

    public function updateWorkspace(AdminSubscriptionRequest $request, Workspace $workspace, AdminUpdateSubscription $update): JsonResponse
    {
        $update->handle($workspace, $request->user(), $request->payload());

        return response()->json($this->workspacePayload($request, $workspace));
    }

    public function markPaid(AdminMarkPaidRequest $request, Payment $payment, MarkPaymentPaid $mark): JsonResponse|RedirectResponse
    {
        $paid = $mark->handle($payment, $request->validated('trx_id'), $request->validated('note'));

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json(['data' => PaymentResource::make($paid)->resolve($request)]);
        }

        return back()->with('toast', 'Payment marked as paid');
    }

    /**
     * @return array<string, mixed>
     */
    private function workspacePayload(Request $request, Workspace $workspace): array
    {
        return CurrentWorkspace::runAs($workspace, function () use ($request, $workspace): array {
            return [
                'data' => [
                    'workspace' => ['id' => $workspace->id, 'name' => $workspace->name],
                    'summary' => BillingSummaryResource::make($workspace)->resolve($request),
                    'plans' => Plan::query()->orderBy('sort')->get(['key', 'name', 'price_minor'])->toArray(),
                    'payments' => PaymentResource::collection(
                        Payment::query()->forWorkspace($workspace)->latest()->limit(8)->get()
                    )->resolve($request),
                ],
            ];
        });
    }
}
