<?php

declare(strict_types=1);

namespace App\Actions\Commerce;

use App\Enums\DeliveryZoneKind;
use App\Exceptions\DomainException;
use App\Models\DeliveryZone;
use App\Support\Audit;

final class SaveDeliveryZone
{
    /**
     * @param  array<string, mixed>  $data
     */
    public function handle(?DeliveryZone $zone, array $data): DeliveryZone
    {
        $zone ??= new DeliveryZone(['position' => (int) DeliveryZone::query()->max('position') + 1, 'kind' => DeliveryZoneKind::Area]);
        $zone->fill(array_intersect_key($data, array_flip(['kind', 'district', 'name', 'description', 'areas', 'charge_minor', 'per_kg_minor', 'cod_fee_bps', 'min_days', 'max_days', 'is_active'])));
        if ($zone->min_days !== null && $zone->max_days !== null && $zone->min_days > $zone->max_days) {
            throw DomainException::make('VALIDATION_FAILED', __('commerce.errors.day_range'), 422, ['max_days' => [__('commerce.errors.day_range')]]);
        }
        $kind = $zone->kind;
        if (in_array($kind, [DeliveryZoneKind::InsideDhaka, DeliveryZoneKind::OutsideDhaka], true)
            && DeliveryZone::query()->where('kind', $kind)->when($zone->exists, fn ($q) => $q->whereKeyNot($zone->id))->exists()) {
            throw DomainException::make('VALIDATION_FAILED', __('commerce.errors.zone_kind_taken'), 422, ['kind' => [__('commerce.errors.zone_kind_taken')]]);
        }
        $zone->save();
        Audit::record('delivery_zone.saved', $zone, ['name' => $zone->name, 'charge_minor' => $zone->charge_minor]);

        return $zone;
    }
}
