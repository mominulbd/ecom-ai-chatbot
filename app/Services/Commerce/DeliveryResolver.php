<?php

declare(strict_types=1);

namespace App\Services\Commerce;

use App\Enums\DeliveryZoneKind;
use App\Models\CommerceSetting;
use App\Models\DeliveryZone;
use Illuminate\Support\Collection;

/**
 * Delivery zone resolution for the current workspace.
 * Order: an active zone (position order) listing the thana/area → an active zone listing the district
 * (area or district kind) → inside_dhaka (district = dhaka) → outside_dhaka. Null when nothing applies.
 */
final class DeliveryResolver
{
    /** @var Collection<int, DeliveryZone>|null */
    private ?Collection $zones = null;

    public function resolve(?string $district, ?string $area = null): ?DeliveryZone
    {
        $district = BdGeo::districtKey($district) ?? ($district ? mb_strtolower($district) : null);
        if ($district === null && $area === null) {
            return null;
        }
        $zones = $this->zones()->where('is_active', true);
        $special = $zones->filter(fn (DeliveryZone $z) => in_array($z->kind, [DeliveryZoneKind::Area, DeliveryZoneKind::District], true));

        foreach (array_filter([$area, $area ? (BdGeo::AREA_PARENT[$area] ?? null) : null]) as $a) {
            if ($z = $special->first(fn (DeliveryZone $z) => in_array($a, $z->areas ?? [], true))) {
                return $z;
            }
        }
        if ($district) {
            $z = $special->first(fn (DeliveryZone $z) => $z->kind === DeliveryZoneKind::District
                ? $z->district === $district
                : in_array($district, $z->areas ?? [], true));
            if ($z) {
                return $z;
            }
        }
        if ($district === 'dhaka' && ($z = $zones->firstWhere('kind', DeliveryZoneKind::InsideDhaka))) {
            return $z;
        }

        return $zones->firstWhere('kind', DeliveryZoneKind::OutsideDhaka);
    }

    /**
     * Customer delivery charge for a zone, applying the free-delivery threshold.
     */
    public function charge(?DeliveryZone $zone, int $subtotalMinor): int
    {
        if ($zone === null) {
            return 0;
        }
        $s = CommerceSetting::current();
        if ($s->free_delivery_threshold_minor !== null && $subtotalMinor >= $s->free_delivery_threshold_minor
            && (! $s->free_delivery_inside_dhaka_only || $zone->kind === DeliveryZoneKind::InsideDhaka)) {
            return 0;
        }

        return $zone->charge_minor;
    }

    /**
     * @return Collection<int, DeliveryZone>
     */
    public function zones(): Collection
    {
        return $this->zones ??= DeliveryZone::query()->orderBy('position')->orderBy('created_at')->get();
    }
}
