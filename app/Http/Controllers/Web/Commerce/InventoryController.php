<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Commerce;

use App\Actions\Commerce\AdjustStock;
use App\Actions\Commerce\InventoryOverview;
use App\Actions\Commerce\UpdateCommerceSettings;
use App\Http\Controllers\Controller;
use App\Http\Requests\Commerce\AdjustStockRequest;
use App\Http\Requests\Commerce\CommerceSettingsRequest;
use App\Http\Resources\Commerce\CommerceSettingResource;
use App\Http\Resources\Commerce\InventoryItemResource;
use App\Http\Resources\Commerce\ProductCategoryResource;
use App\Http\Resources\Commerce\ProductResource;
use App\Http\Resources\Commerce\StockMovementResource;
use App\Models\CommerceSetting;
use App\Models\Product;
use App\Models\ProductCategory;
use App\Support\BanglaDigits;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class InventoryController extends Controller
{
    public function index(Request $request, InventoryOverview $inventory): Response
    {
        $filters = $request->only(['tab', 'q', 'category_id', 'sort']);
        $adjust = $request->query('adjust');

        return Inertia::render('commerce/inventory/index', [
            'items' => InventoryItemResource::collection($inventory->variants($filters)->paginate(min((int) $request->query('per_page', 8), 100))->withQueryString()),
            'filters' => $filters,
            'counts' => $inventory->counts(),
            'kpis' => $inventory->kpis(),
            'demand' => $inventory->demand(),
            'movements' => StockMovementResource::collection($inventory->movements()),
            'settings' => CommerceSettingResource::make(CommerceSetting::current()),
            'categories' => ProductCategoryResource::collection(ProductCategory::query()->orderBy('position')->get()),
            // Adjust-stock drawer: the product whose variant matrix is open (?adjust=<product id>).
            'adjust' => fn () => $adjust && ($p = Product::query()->with(['variants' => fn ($q) => $q->orderBy('position')->withCount(['waitlist' => fn ($w) => $w->whereNull('notified_at')])])->find($adjust))
                ? ProductResource::make($p) : null,
            'can' => ['manage' => Gate::allows('manage-workspace')],
        ]);
    }

    public function adjust(AdjustStockRequest $request, AdjustStock $adjust): RedirectResponse
    {
        $r = $adjust->handle($request->user(), $request->payload());

        return back()->with('toast', __('commerce.toast.stock_saved', ['units' => BanglaDigits::localize($r['units']), 'variants' => BanglaDigits::localize($r['variants'])]));
    }

    public function settings(CommerceSettingsRequest $request, UpdateCommerceSettings $update): RedirectResponse
    {
        $update->handle($request->validated());

        return back()->with('toast', __('commerce.toast.settings_saved'));
    }
}
