<?php

declare(strict_types=1);

namespace App\Services\Ai\Tools;

use App\Services\Ai\Engine\ProductCatalog;
use Illuminate\Contracts\JsonSchema\JsonSchema;

/**
 * Variant availability and price (COMMERCE GetVariantAvailability) plus product details.
 */
final class CheckStockTool extends AgentTool
{
    public function name(): string
    {
        return 'check_stock';
    }

    public function description(): string
    {
        return 'Full details, current price and stock of one product (optionally one variant). Always call this before telling a customer '
            .'something is available in a specific size/colour. Use the product_id from search_products.';
    }

    public function schema(JsonSchema $schema): array
    {
        return [
            'product_id' => $schema->string()->required(),
            'variant_id' => $schema->string(),
        ];
    }

    protected function execute(array $args): array
    {
        $productId = (string) ($args['product_id'] ?? '');
        if (! str()->isUuid($productId)) {
            return ['error' => 'product_not_found'];
        }
        $p = ProductCatalog::load([$productId])[0] ?? null;
        if ($p === null) {
            return ['error' => 'product_not_found'];
        }

        $this->ctx->state->products[$p['product_id']] = ProductCatalog::card($p);
        $this->ctx->state->addSource(['kind' => 'product', 'id' => $p['product_id'], 'title' => $p['name']]);

        $variants = $p['variants'];
        if (! empty($args['variant_id'])) {
            $variants = array_values(array_filter($variants, fn (array $v): bool => $v['variant_id'] === $args['variant_id']));
            if ($variants === []) {
                return ['error' => 'variant_not_found'];
            }
        }

        return [
            'product' => [
                'product_id' => $p['product_id'],
                'name' => $p['name'],
                'description' => $p['description'],
                'tags' => $p['tags'],
                'images' => $p['images'],
            ],
            'variants' => array_map(fn (array $v): array => [
                'variant_id' => $v['variant_id'],
                'title' => $v['title'],
                'options' => $v['options'],
                'price_minor' => $v['price_minor'],
                'compare_at_price_minor' => $v['compare_at_price_minor'],
                'stock_qty' => $v['stock_qty'],
                'in_stock' => $v['in_stock'],
            ], $variants),
            'note' => 'stock_qty null means the seller does not track stock for that variant (it can be ordered).',
        ];
    }

    protected function summarize(array $result): string
    {
        return isset($result['product']['name']) ? 'found: '.$result['product']['name'] : parent::summarize($result);
    }
}
