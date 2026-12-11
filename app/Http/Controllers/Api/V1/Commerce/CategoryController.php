<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Commerce;

use App\Actions\Commerce\DeleteCategory;
use App\Actions\Commerce\SaveCategory;
use App\Http\Controllers\Controller;
use App\Http\Requests\Commerce\CategoryRequest;
use App\Http\Resources\Commerce\ProductCategoryResource;
use App\Models\ProductCategory;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;

/**
 * Product categories with AI synonyms.
 *
 * @tags Commerce · Products
 */
class CategoryController extends Controller
{
    /**
     * List categories (with product counts).
     */
    public function index(): AnonymousResourceCollection
    {
        return ProductCategoryResource::collection(ProductCategory::query()->withCount('products')->orderBy('position')->get());
    }

    /**
     * Create a category.
     */
    public function store(CategoryRequest $request, SaveCategory $save): JsonResponse
    {
        return ProductCategoryResource::make($save->handle(null, $request->payload()))->response()->setStatusCode(201);
    }

    /**
     * Update a category.
     */
    public function update(CategoryRequest $request, ProductCategory $category, SaveCategory $save): ProductCategoryResource
    {
        return ProductCategoryResource::make($save->handle($category, $request->payload()));
    }

    /**
     * Delete a category (products keep existing, uncategorised).
     */
    public function destroy(ProductCategory $category, DeleteCategory $delete): Response
    {
        Gate::authorize('manage-workspace');
        $delete->handle($category);

        return response()->noContent();
    }
}
