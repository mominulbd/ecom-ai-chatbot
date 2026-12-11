<?php

declare(strict_types=1);

namespace App\Actions\Couriers;

use App\Actions\Commerce\ChangeOrderStatus;
use App\Enums\ActorType;
use App\Enums\Couriers\ConsignmentStatus;
use App\Enums\Couriers\CourierEventSource;
use App\Enums\OrderStatus;
use App\Models\CourierConsignment;
use App\Models\CourierConsignmentEvent;
use App\Models\Order;
use App\Models\OrderEvent;
use App\Services\Commerce\OrderRules;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Records a courier status update (webhook / poll / manual) idempotently, moves the consignment forward
 * (older out-of-order updates are logged but don't regress it) and maps the courier status onto the
 * order through Commerce's ChangeOrderStatus (picked up → shipped, delivered → delivered, returned →
 * returned). Commerce rules only allow forward moves, so e.g. confirmed → delivered goes via shipped.
 */
final class ApplyConsignmentUpdate
{
    public function handle(
        CourierConsignment $consignment,
        ?ConsignmentStatus $status,
        ?string $rawStatus,
        CourierEventSource $source,
        ?string $message = null,
        ?\DateTimeInterface $occurredAt = null,
        ?string $dedupeKey = null,
        ?int $deliveryChargeMinor = null,
    ): CourierConsignment {
        $occurredAt = $occurredAt === null ? now() : CarbonImmutable::instance($occurredAt);
        // Steadfast reports a cancelled parcel that was never picked up as "cancelled": that's a cancel, not a return.
        if ($status === ConsignmentStatus::Returned && ! $consignment->status->isPickedUp()) {
            $status = ConsignmentStatus::Cancelled;
        }
        $key = $dedupeKey ?? sha1(implode('|', [$status?->value, $rawStatus, $message, $occurredAt->format(DATE_ATOM)]));
        $key = strlen($key) > 64 ? sha1($key) : $key;

        $changedTo = DB::transaction(function () use ($consignment, $status, $rawStatus, $source, $message, $occurredAt, $key, $deliveryChargeMinor) {
            $exists = CourierConsignmentEvent::query()->where('consignment_id', $consignment->id)->where('dedupe_key', $key)->exists();
            if ($exists) {
                return null;
            }
            $current = $consignment->status;
            CourierConsignmentEvent::query()->create([
                'consignment_id' => $consignment->id,
                'status' => $status ?? $current,
                'raw_status' => $rawStatus,
                'note' => $message !== null ? mb_substr($message, 0, 1000) : null,
                'source' => $source,
                'dedupe_key' => $key,
                'occurred_at' => $occurredAt,
            ]);

            $consignment->last_synced_at = now();
            if ($deliveryChargeMinor !== null) {
                $consignment->delivery_charge_minor = $deliveryChargeMinor;
            }
            $advance = $status !== null && $status !== $current && ! $current->isFinal()
                && ($status->rank() >= $current->rank() || $status === ConsignmentStatus::Hold);
            if ($advance) {
                $consignment->status = $status;
                $consignment->raw_status = $rawStatus ?? $consignment->raw_status;
                if (in_array($status, [ConsignmentStatus::Delivered, ConsignmentStatus::PartialDelivered], true)) {
                    $consignment->delivered_at = $occurredAt;
                }
                if ($status === ConsignmentStatus::Cancelled) {
                    $consignment->cancelled_at = $occurredAt;
                }
            }
            $consignment->save();

            return $advance ? $status : null;
        });

        if ($changedTo !== null) {
            $this->syncOrder($consignment, $changedTo);
        }

        return $consignment->refresh();
    }

    private function syncOrder(CourierConsignment $consignment, ConsignmentStatus $status): void
    {
        $target = $status->orderStatus();
        /** @var Order|null $order */
        $order = Order::query()->find($consignment->order_id);
        if (! $target || ! $order || $order->status === $target) {
            return;
        }
        $note = __('couriers.timeline.order_note', ['courier' => $consignment->courier->label(), 'status' => __('couriers.status.'.$status->value)]);

        $path = $this->path($order->status, $target);
        foreach ($path as $step) {
            if (class_exists(ChangeOrderStatus::class)) {
                $order = app(ChangeOrderStatus::class)->handle($order, null, $step, $note, null, ActorType::System);
            } else {
                // Fallback when Commerce's action is unavailable: update + timeline row directly.
                $from = $order->status;
                $order->forceFill(['status' => $step])->save();
                OrderEvent::query()->create(['order_id' => $order->id, 'from_status' => $from, 'to_status' => $step, 'actor_type' => ActorType::System, 'note' => $note]);
            }
        }
    }

    /**
     * @return list<OrderStatus>
     */
    private function path(OrderStatus $from, OrderStatus $to): array
    {
        if (! class_exists(OrderRules::class) || OrderRules::canTransition($from, $to)) {
            return [$to];
        }
        if (OrderRules::canTransition($from, OrderStatus::Shipped) && OrderRules::canTransition(OrderStatus::Shipped, $to)) {
            return [OrderStatus::Shipped, $to];
        }

        return []; // not reachable (e.g. order cancelled) → leave the order alone
    }
}
