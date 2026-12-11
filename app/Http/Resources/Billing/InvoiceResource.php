<?php

declare(strict_types=1);

namespace App\Http\Resources\Billing;

use App\Models\Invoice;
use App\Support\Money;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * VAT-inclusive tax invoice (Mushak-6.3). `subtotal_minor` excludes VAT, `total_minor` includes it.
 *
 * @mixin Invoice
 */
class InvoiceResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $locale = app()->getLocale();

        return [
            'id' => $this->id,
            'number' => $this->number,
            'status' => $this->status->value,
            'description' => $this->description,
            'period_start' => $this->period_start?->toIso8601String(),
            'period_end' => $this->period_end?->toIso8601String(),
            'quantity' => $this->quantity,
            'subtotal_minor' => $this->subtotal_minor,
            'subtotal_formatted' => Money::format($this->subtotal_minor, $locale),
            'vat_minor' => $this->vat_minor,
            'vat_formatted' => Money::format($this->vat_minor, $locale),
            'total_minor' => $this->total_minor,
            'total_formatted' => Money::format($this->total_minor, $locale),
            'vat_rate_bp' => $this->vat_rate_bp,
            /** @var array{name?: string|null, bin?: string|null, address?: string|null, email?: string|null, contact?: string|null} */
            'buyer' => (object) $this->buyer,
            /** @var array{name?: string, bin?: string, address?: string} */
            'seller' => (object) $this->seller,
            'payment' => $this->whenLoaded('payment', fn () => $this->payment ? [
                'method' => $this->payment->method?->value,
                'gateway' => $this->payment->gateway->value,
                'payer_label' => $this->payment->payer_label,
                'gateway_trx_id' => $this->payment->gateway_trx_id,
                'paid_at' => $this->payment->paid_at?->toIso8601String(),
            ] : null),
            'issued_at' => $this->issued_at->toIso8601String(),
        ];
    }
}
