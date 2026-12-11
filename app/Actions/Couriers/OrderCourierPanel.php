<?php

declare(strict_types=1);

namespace App\Actions\Couriers;

use App\Enums\Couriers\CourierAccountStatus;
use App\Enums\Couriers\CourierCode;
use App\Enums\Couriers\CourierZone;
use App\Http\Resources\Couriers\ConsignmentResource;
use App\Http\Resources\Couriers\RiskCheckResource;
use App\Models\CourierAccount;
use App\Models\CourierConsignment;
use App\Models\CourierRate;
use App\Models\CourierSetting;
use App\Models\CustomerRiskCheck;
use App\Models\Order;
use App\Services\Couriers\Data\ParcelRequest;
use App\Support\Money;

/**
 * Data for the order's courier booking card / "choose courier" modal (Figma 33:45829, 119:7466):
 * consignments with timelines, courier options (charge for the order's zone from the rate card,
 * this customer's record with that courier, cheapest / AI-suggested flags) and the risk check.
 */
final class OrderCourierPanel
{
    public function __construct(private ResolveCourierRoute $router) {}

    /**
     * @return array<string, mixed>
     */
    public function handle(Order $order): array
    {
        $settings = CourierSetting::current();
        $zone = CourierZone::forAddress($order->district, $order->area);
        $accounts = CourierAccount::query()->where('courier', '!=', CourierCode::BdCourier->value)->get()->keyBy(fn ($a) => $a->courier->value);
        $rates = CourierRate::query()->where('zone', $zone->value)->get()->keyBy(fn ($r) => $r->courier->value);
        $risk = CustomerRiskCheck::query()->where('phone', $order->customer_phone)->first();
        $route = $this->router->handle($order, $risk);
        $records = collect($risk->couriers ?? [])->keyBy('courier');

        $connectedRates = $rates->filter(fn ($r, $code) => ($accounts[$code] ?? null)?->status === CourierAccountStatus::Connected);
        $cheapest = $connectedRates->sortBy('charge_minor')->keys()->first();

        $options = collect([CourierCode::Steadfast, CourierCode::Pathao, CourierCode::CarryBee, CourierCode::RedX, CourierCode::Paperfly, CourierCode::ECourier])
            ->map(function (CourierCode $c) use ($accounts, $rates, $records, $route, $cheapest) {
                $acc = $accounts[$c->value] ?? null;
                $rate = $rates[$c->value] ?? null;
                $rec = $records[$c->value] ?? null;

                return [
                    'courier' => $c->value,
                    'name' => $c->label(),
                    'connected' => $acc !== null,
                    'status' => $acc?->status->value ?? 'not_connected',
                    'available' => $acc?->status === CourierAccountStatus::Connected && ! ($rate->pickup_closed ?? false),
                    'service_area' => $rate !== null || $acc === null,
                    'charge_minor' => $rate?->charge_minor,
                    'charge_formatted' => $rate ? Money::format($rate->charge_minor) : null,
                    'cod_fee_bps' => $rate?->cod_fee_bps,
                    'eta' => $c === CourierCode::Pathao ? '1–2' : '2–3',
                    'customer_record' => $rec ? ['delivered' => (int) $rec['delivered'], 'total' => (int) $rec['total']] : null,
                    'suggested' => $route['courier'] === $c,
                    'cheapest' => $cheapest === $c->value,
                    'balance_formatted' => $acc?->balance_minor !== null ? Money::format((int) $acc->balance_minor) : null,
                ];
            })->values()->all();

        return [
            'order_id' => $order->id,
            'zone' => $zone->value,
            'cod_minor' => ParcelRequest::codFor($order),
            'total_minor' => (int) $order->total_minor,
            'bookable' => in_array($order->status->value, ['confirmed', 'packed'], true),
            'defaults' => [
                'weight_grams' => $settings->default_weight_grams,
                'note' => $settings->delivery_note,
                'send_tracking_link' => $settings->send_tracking_link,
            ],
            'suggestion' => [
                'courier' => $route['courier']?->value,
                'action' => $route['action']->value,
                'reason' => $route['reason'],
            ],
            'options' => $options,
            'connected_count' => $accounts->filter(fn ($a) => $a->status === CourierAccountStatus::Connected)->count(),
            'consignments' => ConsignmentResource::collection(
                CourierConsignment::query()->where('order_id', $order->id)->with(['events', 'bookedBy'])->latest()->get()
            )->resolve(),
            'risk' => $risk ? RiskCheckResource::make($risk)->resolve() : null,
        ];
    }
}
