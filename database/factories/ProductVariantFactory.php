<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Models\Product;
use App\Models\ProductVariant;
use Database\Factories\Concerns\TenantFactory;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<ProductVariant>
 */
class ProductVariantFactory extends Factory
{
    use TenantFactory;

    public function definition(): array
    {
        return [
            'workspace_id' => $this->workspaceId(),
            'product_id' => fn (array $a) => Product::factory()->state(['workspace_id' => $a['workspace_id']]),
            'sku' => strtoupper(fake()->unique()->bothify('SKU-####-??')),
            'title' => 'Default',
            'options' => [],
            'price_minor' => fake()->numberBetween(500, 5000) * 100,
            'stock_qty' => fake()->numberBetween(0, 50),
            'track_stock' => true,
            'is_default' => false,
            'position' => 0,
        ];
    }
}
