<?php

declare(strict_types=1);

namespace App\Events\Billing;

use App\Models\Payment;
use Illuminate\Foundation\Events\Dispatchable;

/**
 * A customer paid an order's advance (delivery charge / prepay) through the merchant's bKash or SSLCommerz.
 * COMMERCE may listen to mark the order (payment_status, timeline). Payload: the Payment (purpose order_advance, order_id).
 */
final class OrderAdvancePaid
{
    use Dispatchable;

    public function __construct(public readonly Payment $payment) {}
}
