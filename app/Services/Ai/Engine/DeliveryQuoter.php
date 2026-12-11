<?php

declare(strict_types=1);

namespace App\Services\Ai\Engine;

use App\Enums\DeliveryZoneKind;
use App\Models\DeliveryZone;

/**
 * Delivery charge by zone. Resolution: district override > area zone that lists the district > inside_dhaka
 * (district = dhaka) > outside_dhaka.
 */
final class DeliveryQuoter
{
    /**
     * @param  array{code: string, bn: string, en: string}|null  $district
     * @return array{quote: array<string, mixed>|null, options: list<array<string, mixed>>}
     */
    public static function quote(?array $district): array
    {
        $zones = DeliveryZone::query()->where('is_active', true)->get();
        $inside = $zones->first(fn (DeliveryZone $z): bool => $z->kind === DeliveryZoneKind::InsideDhaka);
        $outside = $zones->first(fn (DeliveryZone $z): bool => $z->kind === DeliveryZoneKind::OutsideDhaka);

        if ($district === null) {
            return [
                'quote' => null,
                'options' => array_values(array_map(fn (DeliveryZone $z): array => self::toQuote($z, null), array_filter([$inside, $outside]))),
            ];
        }

        $zone = $zones->first(fn (DeliveryZone $z): bool => $z->kind === DeliveryZoneKind::District && $z->district === $district['code'])
            ?? $zones->first(fn (DeliveryZone $z): bool => $z->kind === DeliveryZoneKind::Area && in_array($district['code'], (array) ($z->areas ?? []), true))
            ?? ($district['code'] === 'dhaka' ? $inside : $outside);

        return ['quote' => $zone ? self::toQuote($zone, $district) : null, 'options' => []];
    }

    /**
     * @param  array{code: string, bn: string, en: string}|null  $district
     * @return array<string, mixed>
     */
    private static function toQuote(DeliveryZone $z, ?array $district): array
    {
        return [
            'district' => $district,
            'zone' => ['id' => (string) $z->id, 'kind' => $z->kind->value, 'name' => (string) $z->name],
            'delivery_charge_minor' => (int) $z->charge_minor,
            'min_days' => $z->min_days,
            'max_days' => $z->max_days,
        ];
    }
}
