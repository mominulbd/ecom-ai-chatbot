<?php

declare(strict_types=1);

namespace App\Actions\Commerce;

use App\Events\Commerce\OrderUpdated;
use App\Exceptions\DomainException;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\User;
use App\Services\Commerce\BdGeo;
use App\Services\Commerce\OrderPricer;
use App\Services\Commerce\OrderRules;
use App\Services\Commerce\StockLedger;
use App\Support\Audit;
use App\Support\Phone;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;

/**
 * Edit an order. Items, customer, delivery and discount only while draft/confirmed; notes any time.
 * Editing items of a confirmed order moves the reservation by the difference.
 */
final class UpdateOrder
{
    private const array COMMERCE_KEYS = ['items', 'customer_name', 'customer_phone', 'shipping_address', 'district', 'area', 'delivery_zone_id', 'delivery_charge_minor', 'discount_minor', 'contact_id'];

    public function __construct(private OrderPricer $pricer) {}

    /**
     * @param  array<string, mixed>  $data
     */
    public function handle(Order $order, ?User $actor, array $data): Order
    {
        $order = DB::transaction(function () use ($order, $actor, $data) {
            /** @var Order $o */
            $o = Order::query()->lockForUpdate()->findOrFail($order->id);
            $touches = array_intersect(array_keys($data), self::COMMERCE_KEYS) !== [];
            if ($touches && ! OrderRules::isEditable($o->status)) {
                throw DomainException::make('ORDER_NOT_EDITABLE', __('commerce.errors.not_editable'), 409);
            }
            $o->fill(Arr::only($data, ['note', 'internal_note', 'customer_name', 'shipping_address', 'area', 'contact_id']));
            if (array_key_exists('customer_phone', $data)) {
                $o->customer_phone = Phone::normalizeBd((string) $data['customer_phone']) ?? (string) $data['customer_phone'];
            }
            if (array_key_exists('district', $data)) {
                $o->district = BdGeo::districtKey($data['district']) ?? $data['district'];
            }

            if ($touches) {
                $current = $o->items()->get();
                $lines = array_values($current->map(fn (OrderItem $i): array => [
                    'product_id' => $i->product_id,
                    'variant_id' => $i->variant_id,
                    'product_name' => $i->product_name,
                    'variant_title' => $i->variant_title,
                    'sku' => $i->sku,
                    'image_url' => $i->image_url,
                    'unit_price_minor' => $i->unit_price_minor,
                    'quantity' => $i->quantity,
                    'line_total_minor' => $i->line_total_minor,
                ])->all());
                if (isset($data['items'])) {
                    $lines = $this->pricer->priceItems($data['items'], allowPriceOverride: $actor !== null);
                    if (OrderRules::holdsReservation($o->status)) {
                        $before = OrderPricer::quantities($current);
                        $after = OrderPricer::quantities($lines);
                        $take = $give = [];
                        foreach (array_unique([...array_keys($before), ...array_keys($after)]) as $vid) {
                            $d = ($after[$vid] ?? 0) - ($before[$vid] ?? 0);
                            if ($d > 0) {
                                $take[$vid] = $d;
                            } elseif ($d < 0) {
                                $give[$vid] = -$d;
                            }
                        }
                        $ledger = StockLedger::as($actor);
                        $give && $ledger->release($o, $give);
                        $take && $ledger->reserve($o, $take);
                    }
                    $o->items()->delete();
                    foreach ($lines as $line) {
                        $o->items()->create($line);
                    }
                }
                $zoneChanged = array_key_exists('delivery_zone_id', $data) || array_key_exists('district', $data) || array_key_exists('area', $data);
                $override = array_key_exists('delivery_charge_minor', $data) && $data['delivery_charge_minor'] !== null
                    ? (int) $data['delivery_charge_minor']
                    : ($zoneChanged || isset($data['items']) ? null : $o->delivery_charge_minor);
                $totals = $this->pricer->totals($lines, $o->district, $o->area,
                    $data['delivery_zone_id'] ?? ($zoneChanged ? null : $o->delivery_zone_id), $override,
                    (int) ($data['discount_minor'] ?? $o->discount_minor));
                $o->fill(Arr::except($totals, 'zone'));
                $o->delivery_zone_id = $totals['zone']?->id;
            }
            $o->save();
            Audit::record('order.updated', $o, ['number' => $o->number, 'fields' => array_keys($data)]);

            return $o;
        });

        $order->load(['items', 'events.actor', 'deliveryZone', 'contact', 'conversation']);
        rescue(fn () => event(new OrderUpdated($order)), report: false);

        return $order;
    }
}
