<?php

declare(strict_types=1);

namespace App\Services\Commerce;

use App\Enums\ProductStatus;
use App\Exceptions\DomainException;
use App\Models\DeliveryZone;
use App\Models\OrderItem;
use App\Models\ProductVariant;

/**
 * Server-side pricing of order lines (live variant prices + snapshots) and COD totals.
 */
final class OrderPricer
{
    public function __construct(private DeliveryResolver $zones) {}

    /**
     * Merge duplicate variants and price them. Unknown/archived variants are validation errors.
     *
     * @param  list<array{variant_id: string, quantity: int, unit_price_minor?: ?int}>  $items
     * @return list<array{product_id: string, variant_id: string, product_name: string, variant_title: string|null, sku: string|null, image_url: string|null, unit_price_minor: int, quantity: int, line_total_minor: int}> order_items attributes (without order_id)
     */
    public function priceItems(array $items, bool $allowPriceOverride = false): array
    {
        $merged = [];
        foreach ($items as $i => $it) {
            $id = (string) $it['variant_id'];
            $merged[$id] ??= ['quantity' => 0, 'index' => $i, 'unit_price_minor' => null];
            $merged[$id]['quantity'] += (int) $it['quantity'];
            if ($allowPriceOverride && isset($it['unit_price_minor'])) {
                $merged[$id]['unit_price_minor'] = (int) $it['unit_price_minor'];
            }
        }
        $variants = ProductVariant::query()->with(['product.images' => fn ($q) => $q->orderBy('position'), 'images'])
            ->whereIn('id', array_keys($merged))->get()->keyBy('id');

        $errors = [];
        foreach ($merged as $id => $m) {
            $v = $variants->get($id);
            if ($v === null || $v->product === null) {
                $errors["items.{$m['index']}.variant_id"] = [__('commerce.errors.variant_not_found')];
            } elseif ($v->product->status === ProductStatus::Archived) {
                $errors["items.{$m['index']}.variant_id"] = [__('commerce.errors.product_archived')];
            }
        }
        if ($errors !== []) {
            throw DomainException::make('VALIDATION_FAILED', __('commerce.errors.invalid_items'), 422, $errors);
        }

        $lines = [];
        foreach ($merged as $id => $m) {
            $v = $variants->get($id);
            $unit = $m['unit_price_minor'] ?? (int) $v->price_minor;
            $lines[] = [
                'product_id' => $v->product_id,
                'variant_id' => $v->id,
                'product_name' => $v->product->name,
                'variant_title' => count($v->product->option_names) > 0 ? $v->title : null,
                'sku' => $v->sku,
                'image_url' => $v->images->first()->url ?? $v->product->images->first()?->url,
                'unit_price_minor' => $unit,
                'quantity' => $m['quantity'],
                'line_total_minor' => $unit * $m['quantity'],
            ];
        }

        return $lines;
    }

    /**
     * @param  iterable<array{variant_id: ?string, quantity: int}|OrderItem>  $lines
     * @return array<string, int> variant id => quantity
     */
    public static function quantities(iterable $lines): array
    {
        $out = [];
        foreach ($lines as $l) {
            $vid = is_array($l) ? ($l['variant_id'] ?? null) : $l->variant_id;
            $qty = is_array($l) ? $l['quantity'] : $l->quantity;
            if ($vid) {
                $out[$vid] = ($out[$vid] ?? 0) + (int) $qty;
            }
        }

        return $out;
    }

    /**
     * Zone + charge + totals.
     *
     * @param  list<array{line_total_minor: int}>  $lines
     * @return array{zone: ?DeliveryZone, subtotal_minor: int, delivery_charge_minor: int, discount_minor: int, total_minor: int}
     */
    public function totals(array $lines, ?string $district, ?string $area, ?string $zoneId, ?int $chargeOverride, int $discount): array
    {
        $subtotal = (int) array_sum(array_column($lines, 'line_total_minor'));
        $zone = $zoneId ? DeliveryZone::query()->find($zoneId) : $this->zones->resolve($district, $area);
        if ($zoneId && $zone === null) {
            throw DomainException::make('VALIDATION_FAILED', __('commerce.errors.zone_not_found'), 422, ['delivery_zone_id' => [__('commerce.errors.zone_not_found')]]);
        }
        $charge = $chargeOverride ?? $this->zones->charge($zone, $subtotal);
        if ($discount > $subtotal) {
            throw DomainException::make('VALIDATION_FAILED', __('commerce.errors.discount_exceeds'), 422, ['discount_minor' => [__('commerce.errors.discount_exceeds')]]);
        }

        return [
            'zone' => $zone,
            'subtotal_minor' => $subtotal,
            'delivery_charge_minor' => $charge,
            'discount_minor' => $discount,
            'total_minor' => $subtotal + $charge - $discount,
        ];
    }
}
