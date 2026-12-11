<?php

declare(strict_types=1);

namespace App\Actions\Commerce;

use App\Models\ProductVariant;
use App\Services\Commerce\BdGeo;
use App\Services\Commerce\OrderPricer;

/**
 * Live order summary for the order form / AI: priced lines, zone, charge, totals and stock shortfalls. Writes nothing.
 */
final class QuoteOrder
{
    public function __construct(private OrderPricer $pricer) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public function handle(array $data): array
    {
        $lines = $data['items'] ?? [] ? $this->pricer->priceItems($data['items'], allowPriceOverride: true) : [];
        $district = BdGeo::districtKey($data['district'] ?? null) ?? ($data['district'] ?? null);
        $totals = $this->pricer->totals($lines, $district, $data['area'] ?? null, $data['delivery_zone_id'] ?? null,
            isset($data['delivery_charge_minor']) ? (int) $data['delivery_charge_minor'] : null, (int) ($data['discount_minor'] ?? 0));
        $variants = ProductVariant::query()->whereIn('id', array_column($lines, 'variant_id'))->get()->keyBy('id');
        $issues = [];
        foreach ($lines as $l) {
            $v = $variants->get($l['variant_id']);
            if ($v && $v->track_stock && $v->available() < $l['quantity']) {
                $issues[] = ['variant_id' => $v->id, 'requested' => $l['quantity'], 'available' => $v->available()];
            }
        }
        $zone = $totals['zone'];

        return [
            'items' => $lines,
            'subtotal_minor' => $totals['subtotal_minor'],
            'delivery_charge_minor' => $totals['delivery_charge_minor'],
            'discount_minor' => $totals['discount_minor'],
            'total_minor' => $totals['total_minor'],
            'delivery_zone' => $zone ? ['id' => $zone->id, 'name' => $zone->name, 'kind' => $zone->kind->value, 'charge_minor' => $zone->charge_minor, 'min_days' => $zone->min_days, 'max_days' => $zone->max_days] : null,
            'stock_issues' => $issues,
        ];
    }
}
