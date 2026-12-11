<?php

declare(strict_types=1);

namespace App\Actions\Commerce;

use App\Enums\ActorType;
use App\Enums\OrderStatus;
use App\Events\Commerce\OrderUpdated;
use App\Exceptions\DomainException;
use App\Models\Order;
use App\Models\OrderEvent;
use App\Models\User;
use App\Services\Commerce\OrderPricer;
use App\Services\Commerce\OrderRules;
use App\Services\Commerce\StockLedger;
use App\Support\Audit;
use Illuminate\Support\Facades\DB;

/**
 * Validated status change with stock effects: confirm reserves, ship sells (on hand ↓), cancel releases the
 * reservation, return restocks. Cancelling needs a reason. Same status = no-op.
 */
final class ChangeOrderStatus
{
    public function handle(Order $order, ?User $actor, OrderStatus $to, ?string $note = null, ?string $confirmationMethod = null, ActorType $actorType = ActorType::User): Order
    {
        if ($to === OrderStatus::Cancelled && blank($note)) {
            throw DomainException::make('VALIDATION_FAILED', __('commerce.errors.cancel_reason_required'), 422, ['note' => [__('commerce.errors.cancel_reason_required')]]);
        }
        if ($actor === null && $actorType === ActorType::User) {
            $actorType = ActorType::System;
        }

        $changed = DB::transaction(function () use ($order, $actor, $to, $note, $confirmationMethod, $actorType) {
            /** @var Order $o */
            $o = Order::query()->lockForUpdate()->findOrFail($order->id);
            $from = $o->status;
            if ($from === $to) {
                return null;
            }
            if (! OrderRules::canTransition($from, $to)) {
                throw DomainException::make('INVALID_STATUS_TRANSITION', __('commerce.errors.invalid_transition', [
                    'from' => __('commerce.status.'.$from->value), 'to' => __('commerce.status.'.$to->value),
                ]), 409);
            }
            $lines = OrderPricer::quantities($o->items()->get());
            $ledger = StockLedger::as($actor, $actorType);
            switch (OrderRules::stockEffect($from, $to)) {
                case 'reserve':
                    $ledger->reserve($o, $lines);
                    break;
                case 'reserve_sell':
                    $ledger->reserve($o, $lines);
                    $ledger->sell($o, $lines);
                    break;
                case 'sell':
                    $ledger->sell($o, $lines);
                    break;
                case 'release':
                    $ledger->release($o, $lines);
                    break;
                case 'restock':
                    $ledger->restock($o, $lines);
                    break;
            }

            $o->status = $to;
            if ($col = OrderRules::timestampColumn($to)) {
                $o->{$col} = now();
            }
            $o->payment_status = OrderRules::paymentStatusAfter($to, $o->payment_status);
            if ($to === OrderStatus::Cancelled) {
                $o->cancel_reason = trim((string) $note);
            }
            if ($to === OrderStatus::Confirmed) {
                $o->confirmation_method = $confirmationMethod ?? ($actorType === ActorType::Ai ? 'ai' : 'manual');
            }
            $o->save();

            OrderEvent::query()->create([
                'order_id' => $o->id, 'from_status' => $from, 'to_status' => $to,
                'actor_type' => $actorType, 'actor_user_id' => $actor?->id,
                'note' => filled($note) ? trim((string) $note) : ($confirmationMethod ? 'confirmed_via_'.$confirmationMethod : null),
            ]);
            Audit::record('order.status_changed', $o, ['number' => $o->number, 'from' => $from->value, 'to' => $to->value], reason: $to === OrderStatus::Cancelled ? $note : null);

            return $o;
        });

        $result = ($changed ?? $order->refresh())->load(['items', 'events.actor', 'deliveryZone', 'contact', 'conversation']);
        if ($changed) {
            rescue(fn () => event(new OrderUpdated($result)), report: false);
        }

        return $result;
    }
}
