<?php

declare(strict_types=1);

namespace App\Actions\Commerce;

use App\Services\Commerce\BdGeo;
use App\Services\Commerce\DeliveryResolver;

/** Address tester: which zone does a free-text address fall into? */
final class TestDeliveryAddress
{
    public function __construct(private DeliveryResolver $resolver) {}

    /**
     * @return array{matched: bool, district: ?string, district_label: ?string, thana: ?string, thana_label: ?string, area: ?string, area_label: ?string, zone: ?array<string, mixed>, ambiguous: bool}
     */
    public function handle(string $address): array
    {
        ['district' => $district, 'area' => $area, 'thana' => $thana] = BdGeo::detect($address);
        $zone = $this->resolver->resolve($district, $area);

        return [
            'matched' => $zone !== null && $district !== null,
            'district' => $district,
            'district_label' => BdGeo::districtLabel($district),
            'thana' => $thana,
            'thana_label' => BdGeo::areaLabel($thana),
            'area' => $area,
            'area_label' => BdGeo::areaLabel($area),
            'zone' => $zone ? ['id' => $zone->id, 'name' => $zone->name, 'charge_minor' => $zone->charge_minor, 'min_days' => $zone->min_days, 'max_days' => $zone->max_days] : null,
            'ambiguous' => $area === null,
        ];
    }
}
