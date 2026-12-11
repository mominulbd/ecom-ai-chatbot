<?php

declare(strict_types=1);

namespace App\Providers;

use App\Jobs\Ai\EmbedProduct;
use App\Models\Product;
use Illuminate\Support\ServiceProvider;

/**
 * AI feature wiring: keeps product embeddings fresh when COMMERCE creates/updates a product.
 */
class AiServiceProvider extends ServiceProvider
{
    /** Product fields that feed the embedding text (EmbedProduct::text()). */
    public const PRODUCT_FIELDS = ['name', 'name_en', 'description', 'category', 'tags', 'ai_facts', 'status'];

    public function boot(): void
    {
        Product::saved(static function (Product $product): void {
            if (! $product->wasRecentlyCreated && ! $product->wasChanged(self::PRODUCT_FIELDS)) {
                return;
            }
            if (! self::embeddingsConfigured()) {
                return;
            }
            EmbedProduct::dispatch((string) $product->id, (string) $product->workspace_id)->afterCommit();
        });
    }

    public static function embeddingsConfigured(): bool
    {
        foreach ((array) config('ai-models.embeddings.order', []) as $provider) {
            if (filled(config("ai.providers.{$provider}.key")) && filled(config("ai-models.providers.{$provider}.embedding"))) {
                return true;
            }
        }

        return false;
    }
}
