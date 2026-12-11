<?php

declare(strict_types=1);

namespace App\Http\Resources\Billing;

use App\Models\Payment;
use App\Support\Money;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A payment attempt. `redirect_url` is the gateway page to open while the payment is pending.
 * Gateway payloads and credentials are never included.
 *
 * @mixin Payment
 */
class PaymentResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $locale = app()->getLocale();

        return [
            'id' => $this->id,
            'tran_id' => $this->tran_id,
            'purpose' => $this->purpose->value,
            'gateway' => $this->gateway->value,
            'method' => $this->method?->value,
            'status' => $this->status->value,
            'amount_minor' => $this->amount_minor,
            'amount_formatted' => Money::format($this->amount_minor, $locale),
            'discount_minor' => $this->discount_minor,
            'plan_key' => $this->plan_key,
            'billing_cycle' => $this->billing_cycle?->value,
            'credits' => $this->credits,
            'order_id' => $this->order_id,
            'gateway_trx_id' => $this->gateway_trx_id,
            'payer_label' => $this->payer_label,
            'redirect_url' => $this->status->value === 'pending' ? $this->redirect_url : null,
            'failure_reason' => $this->failure_reason,
            'invoice_id' => $this->whenLoaded('invoice', fn () => $this->invoice?->id),
            'paid_at' => $this->paid_at?->toIso8601String(),
            'created_at' => $this->created_at->toIso8601String(),
        ];
    }
}
