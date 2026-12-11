<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\Billing\InvoiceStatus;
use App\Models\Concerns\BelongsToWorkspace;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * VAT-inclusive tax invoice (Mushak-6.3) for a settled SaaS payment.
 *
 * @property string $id
 * @property string $workspace_id
 * @property string|null $payment_id
 * @property string $number
 * @property InvoiceStatus $status
 * @property string $description
 * @property CarbonImmutable|null $period_start
 * @property CarbonImmutable|null $period_end
 * @property int $quantity
 * @property int $subtotal_minor
 * @property int $vat_minor
 * @property int $total_minor
 * @property int $vat_rate_bp
 * @property array<string, string|null> $buyer
 * @property array<string, string|null> $seller
 * @property CarbonImmutable $issued_at
 * @property-read Payment|null $payment
 */
class Invoice extends BaseModel
{
    use BelongsToWorkspace;

    /** @var array<string, string> */
    protected $attributes = ['buyer' => '{}', 'seller' => '{}'];

    protected function casts(): array
    {
        return [
            'status' => InvoiceStatus::class,
            'period_start' => 'datetime',
            'period_end' => 'datetime',
            'issued_at' => 'datetime',
            'quantity' => 'integer',
            'subtotal_minor' => 'integer',
            'vat_minor' => 'integer',
            'total_minor' => 'integer',
            'vat_rate_bp' => 'integer',
            'buyer' => 'array',
            'seller' => 'array',
        ];
    }

    /**
     * @return BelongsTo<Payment, $this>
     */
    public function payment(): BelongsTo
    {
        return $this->belongsTo(Payment::class);
    }
}
