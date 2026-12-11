<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Commerce;

use App\Actions\Commerce\CreateProduct;
use App\Actions\Commerce\DeleteProduct;
use App\Actions\Commerce\DuplicateProduct;
use App\Actions\Commerce\GetVariantAvailability;
use App\Actions\Commerce\ListProducts;
use App\Actions\Commerce\SearchProducts;
use App\Actions\Commerce\UpdateProduct;
use App\Actions\Commerce\UploadProductImage;
use App\Http\Controllers\Controller;
use App\Http\Requests\Commerce\ProductImageRequest;
use App\Http\Requests\Commerce\ProductRequest;
use App\Http\Resources\Commerce\ProductImageResource;
use App\Http\Resources\Commerce\ProductResource;
use App\Models\Product;
use App\Models\ProductImage;
use App\Models\ProductVariant;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;

/**
 * Catalog products with variants (colour × size), images and stock.
 *
 * @tags Commerce · Products
 */
class ProductController extends Controller
{
    /**
     * List products.
     *
     * Filters: `q` (name, English name, SKU, tags), `status` (active|draft|archived), `stock` (in|low|out),
     * `category_id`, `sort` (newest|oldest|name|price_asc|price_desc|stock). Cursor-paginated (`per_page` ≤ 100).
     */
    public function index(Request $request, ListProducts $list): AnonymousResourceCollection
    {
        $q = $list->query($request->only(['q', 'status', 'stock', 'category_id', 'sort']));

        return ProductResource::collection($q->cursorPaginate(min((int) $request->query('per_page', 30), 100)))
            ->additional(['counts' => $list->counts()]);
    }

    /**
     * Search products (AI / picker).
     *
     * Keyword + semantic (pgvector) search over active products. Returns at most `limit` (≤ 20) products with variants.
     */
    public function search(Request $request, SearchProducts $search): AnonymousResourceCollection
    {
        $request->validate(['q' => ['required', 'string', 'max:200'], 'limit' => ['nullable', 'integer', 'min:1', 'max:20']]);

        return ProductResource::collection($search->handle((string) $request->query('q'), (int) $request->query('limit', 5), includeSoldOut: true));
    }

    /**
     * Create a product.
     *
     * Send `variants` for a colour × size matrix, or `price_minor` + `stock_qty` for a single-variant product.
     * Images: `images[]` with `media_asset_id` (from the upload endpoint) or an external `url`.
     */
    public function store(ProductRequest $request, CreateProduct $create): JsonResponse
    {
        return ProductResource::make($create->handle(CurrentWorkspace::get(), $request->user(), $request->validated()))->response()->setStatusCode(201);
    }

    /**
     * Show a product with variants and images.
     */
    public function show(Product $product): ProductResource
    {
        return ProductResource::make($product->load(['variants' => fn ($q) => $q->orderBy('position'), 'images' => fn ($q) => $q->orderBy('position')]));
    }

    /**
     * Update a product.
     *
     * Partial update. `variants` (when sent) replaces the full set: include `id` to keep a variant, omit it to add one.
     */
    public function update(ProductRequest $request, Product $product, UpdateProduct $update): ProductResource
    {
        return ProductResource::make($update->handle($product, $request->user(), $request->validated()));
    }

    /**
     * Delete a product (soft delete).
     */
    public function destroy(Product $product, DeleteProduct $delete): Response
    {
        Gate::authorize('manage-workspace');
        $delete->handle($product);

        return response()->noContent();
    }

    /**
     * Duplicate a product as a draft.
     */
    public function duplicate(Request $request, Product $product, DuplicateProduct $duplicate): JsonResponse
    {
        Gate::authorize('manage-workspace');

        return ProductResource::make($duplicate->handle($product, $request->user()))->response()->setStatusCode(201);
    }

    /**
     * Upload a product image.
     *
     * Multipart `file` (jpg/png/webp ≤ 5 MB). Stored on S3 and appended to the product's images.
     */
    public function uploadImage(ProductImageRequest $request, Product $product, UploadProductImage $upload): JsonResponse
    {
        $r = $upload->handle($request->file('file'), $request->user(), $product, $request->input('alt'));

        return ProductImageResource::make($r['image'])->response()->setStatusCode(201);
    }

    /**
     * Remove a product image.
     */
    public function destroyImage(Product $product, string $image): Response
    {
        Gate::authorize('manage-workspace');
        ProductImage::query()->where('product_id', $product->id)->whereKey($image)->firstOrFail()->delete();

        return response()->noContent();
    }

    /**
     * Variant availability.
     *
     * Live price and sellable units (`available` = on hand − reserved; 9999 when stock is not tracked).
     *
     * @return array{data: array{variant_id: string, price_minor: int, available: int}}
     */
    public function availability(ProductVariant $variant, GetVariantAvailability $availability): array
    {
        return ['data' => ['variant_id' => $variant->id, ...$availability->handle($variant)]];
    }
}
