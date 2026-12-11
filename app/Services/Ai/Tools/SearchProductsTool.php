<?php

declare(strict_types=1);

namespace App\Services\Ai\Tools;

use App\Services\Ai\Engine\ProductCatalog;
use Illuminate\Contracts\JsonSchema\JsonSchema;

final class SearchProductsTool extends AgentTool
{
    public function name(): string
    {
        return 'search_products';
    }

    public function description(): string
    {
        return 'Search the shop\'s catalog. Use for any question about products, prices, sizes, colours or availability. '
            .'Customers often write Banglish: pass the query as written AND alternate spellings in Bangla script / English in alternate_queries '
            ."(e.g. query 'lal shari', alternate_queries ['লাল শাড়ি', 'red saree']). Prices in results are in taka.";
    }

    public function schema(JsonSchema $schema): array
    {
        return [
            'query' => $schema->string()->max(200)->description('What the customer is looking for. Empty string lists recent products.')->required(),
            'alternate_queries' => $schema->array()->items($schema->string()->max(200))->max(3),
            'min_price_taka' => $schema->number()->min(0),
            'max_price_taka' => $schema->number()->min(0),
            'in_stock_only' => $schema->boolean()->description('Default true.'),
            'limit' => $schema->integer()->min(1)->max(10),
        ];
    }

    protected function execute(array $args): array
    {
        $state = $this->ctx->state;
        $state->retrievalCalls++;
        $query = trim((string) ($args['query'] ?? ''));
        $limit = (int) ($args['limit'] ?? 5);
        $min = self::takaToMinor($args['min_price_taka'] ?? null);
        $max = self::takaToMinor($args['max_price_taka'] ?? null);
        $inStock = (bool) ($args['in_stock_only'] ?? true);

        $embedding = $query !== '' ? ($this->ctx->embedQuery)($query) : null;
        $list = ProductCatalog::search($query, $limit, $embedding, $min, $max, $inStock);

        foreach ((array) ($args['alternate_queries'] ?? []) as $alt) {
            if (count($list) >= $limit || ! is_string($alt) || trim($alt) === '') {
                continue;
            }
            $seen = array_column($list, 'product_id');
            foreach (ProductCatalog::search($alt, $limit, null, $min, $max, $inStock) as $p) {
                if (! in_array($p['product_id'], $seen, true)) {
                    $list[] = $p;
                }
            }
        }
        $list = array_slice($list, 0, max(1, min($limit, 10)));

        if ($list !== []) {
            $state->retrievalHits++;
        }
        foreach ($list as $p) {
            $state->products[$p['product_id']] = ProductCatalog::card($p);
            $state->addSource(['kind' => 'product', 'id' => $p['product_id'], 'title' => $p['name']]);
        }

        return ['products' => array_map(fn (array $p): array => ProductCatalog::compact($p), $list)];
    }

    protected function summarize(array $result): string
    {
        return count($result['products'] ?? []).' result(s)';
    }
}
