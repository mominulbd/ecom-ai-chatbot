<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Commerce;

use App\Actions\Commerce\AdjustStock;
use App\Actions\Commerce\InventoryOverview;
use App\Actions\Commerce\UpdateCommerceSettings;
use App\Http\Controllers\Controller;
use App\Http\Requests\Commerce\AdjustStockRequest;
use App\Http\Requests\Commerce\CommerceSettingsRequest;
use App\Http\Resources\Commerce\CommerceSettingResource;
use App\Http\Resources\Commerce\InventoryItemResource;
use App\Http\Resources\Commerce\StockMovementResource;
use App\Models\CommerceSetting;
use App\Models\StockMovement;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/**
 * Inventory: variant stock (on hand / reserved / available), adjustments, movement log, stock rules.
 *
 * @tags Commerce · Inventory
 */
class InventoryController extends Controller
{
    /**
     * List variant stock.
     *
     * Filters: `tab` (all|low|out|reserved), `q`, `category_id`, `product_id`, `sort` (low_first|name|on_hand). Cursor-paginated.
     */
    public function index(Request $request, InventoryOverview $inventory): AnonymousResourceCollection
    {
        $q = $inventory->variants($request->only(['tab', 'q', 'category_id', 'product_id', 'sort']));

        return InventoryItemResource::collection($q->cursorPaginate(min((int) $request->query('per_page', 30), 100)));
    }

    /**
     * Inventory summary.
     *
     * KPIs (on hand, stock value, low stock, reserved), tab counts, demand for sold-out variants (waitlist) and stock rules.
     */
    public function summary(InventoryOverview $inventory): JsonResponse
    {
        return response()->json(['data' => [
            'kpis' => $inventory->kpis(),
            'counts' => $inventory->counts(),
            'demand' => $inventory->demand(),
            'settings' => CommerceSettingResource::make(CommerceSetting::current())->resolve(),
        ]]);
    }

    /**
     * Stock movement log.
     *
     * Optional `variant_id` / `product_id` / `reason` filters. Cursor-paginated, newest first.
     */
    public function movements(Request $request): AnonymousResourceCollection
    {
        $q = StockMovement::query()->with(['product:id,name', 'variant:id,title', 'order:id,number', 'actor:id,name'])
            ->when($request->query('variant_id'), fn ($w, $v) => $w->where('variant_id', $v))
            ->when($request->query('product_id'), fn ($w, $v) => $w->where('product_id', $v))
            ->when($request->query('reason'), fn ($w, $v) => $w->where('reason', $v))
            ->orderByDesc('created_at')->orderByDesc('id');

        return StockMovementResource::collection($q->cursorPaginate(min((int) $request->query('per_page', 30), 100)));
    }

    /**
     * Adjust stock.
     *
     * `mode` add (± delta) or set (new on-hand total) for one or many variants, with a `reason`
     * (restock | return | damage | correction) and an optional note.
     *
     * @return array{data: array{units: int, variants: int, waitlisted: int, movements: mixed}}
     */
    public function adjust(AdjustStockRequest $request, AdjustStock $adjust): array
    {
        $r = $adjust->handle($request->user(), $request->payload());

        return ['data' => ['units' => $r['units'], 'variants' => $r['variants'], 'waitlisted' => $r['waitlisted'], 'movements' => StockMovementResource::collection($r['movements'])->resolve()]];
    }

    /**
     * Commerce settings.
     *
     * Stock rules, low-stock threshold, free delivery threshold, invoice size, order prefix.
     */
    public function settings(): CommerceSettingResource
    {
        return CommerceSettingResource::make(CommerceSetting::current());
    }

    /**
     * Update commerce settings.
     */
    public function updateSettings(CommerceSettingsRequest $request, UpdateCommerceSettings $update): CommerceSettingResource
    {
        return CommerceSettingResource::make($update->handle($request->validated()));
    }
}
