<?php

declare(strict_types=1);

use App\Enums\DeliveryZoneKind;
use App\Models\DeliveryZone;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\Workspace;
use App\Support\Tenancy\CurrentWorkspace;

/**
 * A product with colour variants (price in poisha) inside $ws.
 *
 * @param  array<string, int>  $stock  colour => qty
 */
function commerceProduct(Workspace $ws, string $name = 'জামদানি শাড়ি', array $stock = ['লাল' => 5, 'নীল' => 0], int $price = 490000): Product
{
    return CurrentWorkspace::runAs($ws, function () use ($name, $stock, $price, $ws) {
        $p = Product::query()->create(['name' => $name, 'status' => 'active', 'option_names' => ['রং']]);
        $i = 0;
        foreach ($stock as $colour => $qty) {
            ProductVariant::query()->create([
                'product_id' => $p->id, 'sku' => 'SKU-'.substr(md5($name.$colour.$ws->id), 0, 8), 'title' => $colour, 'options' => ['রং' => $colour],
                'price_minor' => $price, 'stock_qty' => $qty, 'is_default' => $i === 0, 'position' => $i++,
            ]);
        }

        return $p->load('variants');
    });
}

function commerceZones(Workspace $ws): void
{
    CurrentWorkspace::runAs($ws, function (): void {
        DeliveryZone::query()->create(['kind' => DeliveryZoneKind::InsideDhaka, 'name' => 'ঢাকার ভিতরে', 'charge_minor' => 6000, 'position' => 0]);
        DeliveryZone::query()->create(['kind' => DeliveryZoneKind::OutsideDhaka, 'name' => 'ঢাকার বাইরে', 'charge_minor' => 12000, 'position' => 9]);
    });
}
