<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Billing;

use App\Actions\Billing\CreateOrderPaymentLink;
use App\Actions\Billing\UpdatePaymentSettings;
use App\Http\Controllers\Controller;
use App\Http\Requests\Billing\CreateOrderPaymentLinkRequest;
use App\Http\Requests\Billing\UpdatePaymentSettingsRequest;
use App\Http\Resources\Billing\PaymentResource;
use App\Http\Resources\Billing\PaymentSettingResource;
use App\Models\Order;
use App\Models\PaymentSetting;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Http\JsonResponse;

/**
 * @tags Billing
 */
class PaymentSettingsController extends Controller
{
    /**
     * Customer payment methods
     *
     * The merchant's accepted payment methods (COD, bKash, Nagad, Rocket, bank, card) and advance-payment rules.
     */
    public function show(): PaymentSettingResource
    {
        return PaymentSettingResource::make(PaymentSetting::current());
    }

    /**
     * Update customer payment methods
     *
     * Owner/admin. Partial update; gateway credentials are write-only.
     */
    public function update(UpdatePaymentSettingsRequest $request, UpdatePaymentSettings $update): PaymentSettingResource
    {
        return PaymentSettingResource::make($update->handle(CurrentWorkspace::get(), $request->validated()));
    }

    /**
     * Order advance-payment link
     *
     * Creates (or reuses) a bKash/Nagad payment link for the order's advance (rule amount unless `amount_minor`).
     * Share `url` with the customer.
     *
     * @response 201 array{data: PaymentResource, url: string}
     */
    public function orderLink(CreateOrderPaymentLinkRequest $request, Order $order, CreateOrderPaymentLink $create): JsonResponse
    {
        $payment = $create->handle($order, $request->validated('amount_minor'), $request->validated('method') ?? 'bkash');

        return PaymentResource::make($payment)->additional(['url' => CreateOrderPaymentLink::url($payment)])->response()->setStatusCode(201);
    }
}
