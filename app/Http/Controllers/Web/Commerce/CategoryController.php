<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Commerce;

use App\Actions\Commerce\DeleteCategory;
use App\Actions\Commerce\SaveCategory;
use App\Http\Controllers\Controller;
use App\Http\Requests\Commerce\CategoryRequest;
use App\Http\Resources\Commerce\ProductCategoryResource;
use App\Models\ProductCategory;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class CategoryController extends Controller
{
    public function index(): Response
    {
        return Inertia::render('commerce/products/categories', [
            'categories' => ProductCategoryResource::collection(ProductCategory::query()->withCount('products')->orderBy('position')->get()),
            'can' => ['manage' => Gate::allows('manage-workspace')],
        ]);
    }

    public function store(CategoryRequest $request, SaveCategory $save): RedirectResponse
    {
        $save->handle(null, $request->payload());

        return back()->with('toast', __('commerce.toast.category_saved'));
    }

    public function update(CategoryRequest $request, ProductCategory $category, SaveCategory $save): RedirectResponse
    {
        $save->handle($category, $request->payload());

        return back()->with('toast', __('commerce.toast.category_saved'));
    }

    public function destroy(ProductCategory $category, DeleteCategory $delete): RedirectResponse
    {
        Gate::authorize('manage-workspace');
        $delete->handle($category);

        return back()->with('toast', __('commerce.toast.category_deleted'));
    }
}
