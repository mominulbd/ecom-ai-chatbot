<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Enums\ProductStatus;
use App\Models\Product;
use App\Models\ProductVariant;
use Database\Factories\Concerns\TenantFactory;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Product>
 */
class ProductFactory extends Factory
{
    use TenantFactory;

    public function definition(): array
    {
        return [
            'workspace_id' => $this->workspaceId(),
            'name' => fake()->randomElement(['Cotton Panjabi', 'Silk Saree', 'Denim Jeans', 'Linen Shirt', 'Kurti', 'Three-piece']).' '.fake()->colorName(),
            'description' => fake()->sentence(12),
            'category' => fake()->randomElement(['Men', 'Women', 'Kids']),
            'status' => ProductStatus::Active,
            'tags' => [],
            'option_names' => [],
        ];
    }

    /**
     * Also create a default variant at the given price (poisha).
     */
    public function withDefaultVariant(int $priceMinor = 150000, int $stock = 10): static
    {
        return $this->afterCreating(function (Product $product) use ($priceMinor, $stock): void {
            ProductVariant::factory()->for($product)->create([
                'workspace_id' => $product->workspace_id,
                'is_default' => true,
                'price_minor' => $priceMinor,
                'stock_qty' => $stock,
            ]);
        });
    }
}
