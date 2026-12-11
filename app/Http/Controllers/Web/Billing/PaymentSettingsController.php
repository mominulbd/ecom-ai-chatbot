<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Billing;

use App\Actions\Billing\CreateOrderPaymentLink;
use App\Actions\Billing\UpdatePaymentSettings;
use App\Http\Controllers\Controller;
use App\Http\Requests\Billing\CreateOrderPaymentLinkRequest;
use App\Http\Requests\Billing\UpdatePaymentSettingsRequest;
use App\Http\Resources\Billing\PaymentResource;
use App\Http\Resources\Billing\PaymentSettingResource;
use App\Models\DeliveryZone;
use App\Models\Order;
use App\Models\PaymentSetting;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Settings → Payment methods (Figma 87:9615): the merchant's customer payment methods and advance rules,
 * plus advance-payment links for orders.
 */
class PaymentSettingsController extends Controller
{
    public function edit(): Response
    {
        Gate::authorize('manage-workspace');

        return Inertia::render('billing/payment-methods', [
            'settings' => PaymentSettingResource::make(PaymentSetting::current())->resolve(),
            'delivery_charge_minor' => (int) (DeliveryZone::query()->where('kind', 'outside_dhaka')->value('charge_minor') ?? 12000),
            'nagad_requests' => 0,
        ]);
    }

    public function update(UpdatePaymentSettingsRequest $request, UpdatePaymentSettings $update): RedirectResponse
    {
        $update->handle(CurrentWorkspace::get(), $request->validated());

        return back()->with('toast', __('billing.toasts.payment_settings_saved'));
    }

    /** Create (or reuse) an advance-payment link for an order; JSON so the inbox/order panels can copy it. */
    public function orderLink(CreateOrderPaymentLinkRequest $request, Order $order, CreateOrderPaymentLink $create): JsonResponse
    {
        $payment = $create->handle($order, $request->validated('amount_minor'), $request->validated('method') ?? 'bkash');

        return PaymentResource::make($payment)->additional(['url' => CreateOrderPaymentLink::url($payment)])->response()->setStatusCode(201);
    }
}
