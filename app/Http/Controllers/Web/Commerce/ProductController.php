<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Commerce;

use App\Actions\Commerce\CreateProduct;
use App\Actions\Commerce\DeleteProduct;
use App\Actions\Commerce\DuplicateProduct;
use App\Actions\Commerce\ListProducts;
use App\Actions\Commerce\UpdateProduct;
use App\Actions\Commerce\UploadProductImage;
use App\Enums\ProductStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Commerce\ProductImageRequest;
use App\Http\Requests\Commerce\ProductRequest;
use App\Http\Resources\Commerce\ProductCategoryResource;
use App\Http\Resources\Commerce\ProductResource;
use App\Models\Product;
use App\Models\ProductCategory;
use App\Services\Commerce\ProductRules;
use App\Support\BanglaDigits;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class ProductController extends Controller
{
    public function index(Request $request, ListProducts $list): Response
    {
        $filters = $request->only(['q', 'status', 'stock', 'category_id', 'sort', 'view']);
        $page = $list->query($filters)->paginate(min((int) $request->query('per_page', 10), 100))->withQueryString();

        return Inertia::render('commerce/products/index', [
            'products' => ProductResource::collection($page),
            'filters' => $filters,
            'counts' => $list->counts(),
            'categories' => ProductCategoryResource::collection(ProductCategory::query()->withCount('products')->orderBy('position')->get()),
            'plan' => ['used' => Product::query()->count(), 'limit' => (int) (CurrentWorkspace::get()->getAttribute('product_limit') ?? 50), 'name' => 'Starter'],
            'readiness' => fn () => $this->readiness(),
            'can' => ['manage' => Gate::allows('manage-workspace')],
        ]);
    }

    /**
     * AI readiness banner: how many non-archived products pass the readiness checks.
     *
     * @return array{ready: int, total: int, missing: array<string, int>, first_id: ?string}
     */
    private function readiness(): array
    {
        $first = null;
        $ready = 0;
        $total = 0;
        $missing = [];
        Product::query()->where('status', '!=', 'archived')->with(['variants', 'images'])->lazy(200)->each(function (Product $p) use (&$ready, &$total, &$missing, &$first) {
            $r = ProductRules::aiReadiness($p);
            $first ??= $r['ready'] ? null : $p->id;
            $total++;
            $ready += $r['ready'] ? 1 : 0;
            foreach ($r['checks'] as $c) {
                if (! $c['ok']) {
                    $missing[$c['key']] = ($missing[$c['key']] ?? 0) + 1;
                }
            }
        });

        return ['ready' => $ready, 'total' => $total, 'missing' => $missing, 'first_id' => $first];
    }

    public function create(): Response
    {
        Gate::authorize('manage-workspace');

        return Inertia::render('commerce/products/edit', [
            'product' => null,
            'categories' => ProductCategoryResource::collection(ProductCategory::query()->orderBy('position')->get()),
        ]);
    }

    public function store(ProductRequest $request, CreateProduct $create): RedirectResponse
    {
        $product = $create->handle(CurrentWorkspace::get(), $request->user(), $request->validated());

        return to_route('commerce.products.edit', $product)->with('toast', __('commerce.toast.product_saved'));
    }

    public function show(Product $product): RedirectResponse
    {
        return to_route('commerce.products.edit', $product);
    }

    public function edit(Product $product): Response
    {
        $product->load(['variants' => fn ($q) => $q->orderBy('position'), 'images' => fn ($q) => $q->orderBy('position'), 'productCategory']);

        return Inertia::render('commerce/products/edit', [
            'product' => ProductResource::make($product),
            'categories' => ProductCategoryResource::collection(ProductCategory::query()->orderBy('position')->get()),
            'can' => ['manage' => Gate::allows('manage-workspace')],
        ]);
    }

    public function update(ProductRequest $request, Product $product, UpdateProduct $update): RedirectResponse
    {
        $update->handle($product, $request->user(), $request->validated());

        return back()->with('toast', __('commerce.toast.product_saved'));
    }

    public function destroy(Product $product, DeleteProduct $delete): RedirectResponse
    {
        Gate::authorize('manage-workspace');
        $delete->handle($product);

        return to_route('commerce.products.index')->with('toast', __('commerce.toast.product_deleted'));
    }

    public function duplicate(Request $request, Product $product, DuplicateProduct $duplicate): RedirectResponse
    {
        Gate::authorize('manage-workspace');
        $copy = $duplicate->handle($product, $request->user());

        return to_route('commerce.products.edit', $copy)->with('toast', __('commerce.toast.product_duplicated'));
    }

    /** Bulk: set status (active / draft / archived) or delete. */
    public function bulk(Request $request, DeleteProduct $delete): RedirectResponse
    {
        Gate::authorize('manage-workspace');
        $data = $request->validate([
            'ids' => ['required', 'array', 'min:1', 'max:200'], 'ids.*' => ['uuid'],
            'action' => ['required', Rule::in(['active', 'draft', 'archived', 'delete'])],
        ]);
        $products = Product::query()->whereIn('id', $data['ids'])->get();
        foreach ($products as $p) {
            $data['action'] === 'delete' ? $delete->handle($p) : $p->update(['status' => ProductStatus::from($data['action'])]);
        }

        return back()->with('toast', __('commerce.toast.bulk_done', ['count' => BanglaDigits::localize($products->count())]));
    }

    /** Upload an image for the editor (stored on S3, attached when the product is saved). */
    public function uploadImage(ProductImageRequest $request, UploadProductImage $upload): JsonResponse
    {
        $r = $upload->handle($request->file('file'), $request->user(), null, $request->input('alt'));

        return response()->json(['media_asset_id' => $r['asset']->id, 'url' => $r['url']], 201);
    }
}
