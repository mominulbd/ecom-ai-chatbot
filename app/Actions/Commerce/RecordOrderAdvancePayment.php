<?php

declare(strict_types=1);

namespace App\Actions\Commerce;

use App\Enums\ActorType;
use App\Enums\Billing\BillingPaymentStatus;
use App\Enums\Billing\PaymentPurpose;
use App\Enums\PaymentStatus;
use App\Events\Commerce\OrderUpdated;
use App\Models\Order;
use App\Models\OrderEvent;
use App\Models\Payment;
use App\Support\Audit;
use Illuminate\Support\Facades\DB;

/**
 * Applies a settled advance payment (BILLING's OrderAdvancePaid) to its order: advance_paid_minor is recomputed from
 * all paid order_advance payments (idempotent on re-delivery), payment_status becomes paid once the total is covered,
 * a timeline event is written once per payment and OrderUpdated is broadcast. Call inside the payment's workspace.
 */
class RecordOrderAdvancePayment
{
    public function handle(Payment $payment): ?Order
    {
        if ($payment->purpose !== PaymentPurpose::OrderAdvance || $payment->status !== BillingPaymentStatus::Paid || $payment->order_id === null) {
            return null;
        }

        $marker = 'advance_paid:'.$payment->id.':'.$payment->amount_minor;

        $order = DB::transaction(function () use ($payment, $marker): ?Order {
            $o = Order::query()->whereKey($payment->order_id)->lockForUpdate()->first();
            if ($o === null) {
                return null;
            }
            $paid = (int) Payment::query()->where('order_id', $o->id)
                ->where('purpose', PaymentPurpose::OrderAdvance)->where('status', BillingPaymentStatus::Paid)->sum('amount_minor');
            $o->advance_paid_minor = $paid;
            if ($paid >= $o->total_minor && $o->payment_status === PaymentStatus::Unpaid) {
                $o->payment_status = PaymentStatus::Paid;
            }
            $o->save();

            if (! OrderEvent::query()->where('order_id', $o->id)->where('note', $marker)->exists()) {
                OrderEvent::query()->create([
                    'order_id' => $o->id, 'from_status' => $o->status, 'to_status' => $o->status,
                    'actor_type' => ActorType::System, 'note' => $marker,
                ]);
                Audit::record('order.advance_paid', $o, ['number' => $o->number, 'payment_id' => $payment->id, 'amount_minor' => $payment->amount_minor]);
            }

            return $o;
        });

        if ($order !== null) {
            $order->load(['items', 'events.actor', 'deliveryZone', 'contact', 'conversation']);
            rescue(fn () => event(new OrderUpdated($order)), report: false);
        }

        return $order;
    }
}
