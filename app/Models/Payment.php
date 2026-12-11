<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\Billing\BillingCycle;
use App\Enums\Billing\BillingPaymentStatus;
use App\Enums\Billing\CheckoutMethod;
use App\Enums\Billing\PaymentGateway;
use App\Enums\Billing\PaymentPurpose;
use App\Models\Concerns\BelongsToWorkspace;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;

/**
 * A payment attempt: SaaS plan / top-up (paid to us) or an order advance (paid to the merchant).
 *
 * @property string $id
 * @property string $workspace_id
 * @property PaymentPurpose $purpose
 * @property PaymentGateway $gateway
 * @property CheckoutMethod|null $method
 * @property BillingPaymentStatus $status
 * @property int $amount_minor
 * @property int $discount_minor
 * @property string $currency
 * @property string|null $plan_key
 * @property BillingCycle|null $billing_cycle
 * @property int|null $credits
 * @property string|null $coupon_id
 * @property string|null $order_id
 * @property string $tran_id
 * @property string|null $gateway_ref
 * @property string|null $gateway_trx_id
 * @property string|null $val_id
 * @property string|null $payer_label
 * @property string|null $redirect_url
 * @property array<string, mixed> $raw
 * @property string|null $failure_reason
 * @property string|null $created_by_user_id
 * @property CarbonImmutable|null $paid_at
 * @property CarbonImmutable $created_at
 * @property-read Invoice|null $invoice
 * @property-read Plan|null $plan
 * @property-read Order|null $order
 */
class Payment extends BaseModel
{
    use BelongsToWorkspace;

    /** @var array<string, string> */
    protected $attributes = ['raw' => '{}'];

    protected $hidden = ['raw'];

    protected function casts(): array
    {
        return [
            'purpose' => PaymentPurpose::class,
            'gateway' => PaymentGateway::class,
            'method' => CheckoutMethod::class,
            'status' => BillingPaymentStatus::class,
            'billing_cycle' => BillingCycle::class,
            'amount_minor' => 'integer',
            'discount_minor' => 'integer',
            'credits' => 'integer',
            'raw' => 'array',
            'paid_at' => 'datetime',
        ];
    }

    /**
     * @return HasOne<Invoice, $this>
     */
    public function invoice(): HasOne
    {
        return $this->hasOne(Invoice::class);
    }

    /**
     * @return BelongsTo<Plan, $this>
     */
    public function plan(): BelongsTo
    {
        return $this->belongsTo(Plan::class, 'plan_key', 'key');
    }

    /**
     * @return BelongsTo<Order, $this>
     */
    public function order(): BelongsTo
    {
        return $this->belongsTo(Order::class);
    }

    /**
     * @return BelongsTo<Coupon, $this>
     */
    public function coupon(): BelongsTo
    {
        return $this->belongsTo(Coupon::class);
    }

    public function isSettled(): bool
    {
        return in_array($this->status, [BillingPaymentStatus::Paid, BillingPaymentStatus::Refunded], true);
    }

    /** Append a gateway payload under a key (kept for audits/debugging; never exposed in resources). */
    public function pushRaw(string $key, mixed $payload): void
    {
        $this->raw = [...($this->raw ?? []), $key => $payload];
    }
}
