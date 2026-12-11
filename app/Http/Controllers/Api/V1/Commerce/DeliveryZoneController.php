<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Commerce;

use App\Actions\Commerce\ReorderDeliveryZones;
use App\Actions\Commerce\SaveDeliveryZone;
use App\Actions\Commerce\TestDeliveryAddress;
use App\Http\Controllers\Controller;
use App\Http\Requests\Commerce\DeliveryZoneRequest;
use App\Http\Requests\Commerce\ReorderZonesRequest;
use App\Http\Requests\Commerce\TestAddressRequest;
use App\Http\Resources\Commerce\DeliveryZoneResource;
use App\Models\DeliveryZone;
use App\Services\Commerce\BdGeo;
use App\Support\Audit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;

/**
 * Delivery zones and charges (inside / outside Dhaka, sub-areas, district overrides).
 *
 * @tags Commerce · Delivery zones
 */
class DeliveryZoneController extends Controller
{
    /**
     * List delivery zones (match order).
     */
    public function index(): AnonymousResourceCollection
    {
        return DeliveryZoneResource::collection(DeliveryZone::query()->orderBy('position')->orderBy('created_at')->get());
    }

    /**
     * Create a delivery zone.
     */
    public function store(DeliveryZoneRequest $request, SaveDeliveryZone $save): JsonResponse
    {
        return DeliveryZoneResource::make($save->handle(null, $request->validated()))->response()->setStatusCode(201);
    }

    /**
     * Show a delivery zone.
     */
    public function show(DeliveryZone $zone): DeliveryZoneResource
    {
        return DeliveryZoneResource::make($zone);
    }

    /**
     * Update a delivery zone.
     */
    public function update(DeliveryZoneRequest $request, DeliveryZone $zone, SaveDeliveryZone $save): DeliveryZoneResource
    {
        return DeliveryZoneResource::make($save->handle($zone, $request->validated()));
    }

    /**
     * Delete a delivery zone.
     */
    public function destroy(DeliveryZone $zone): Response
    {
        Gate::authorize('manage-workspace');
        $zone->delete();
        Audit::record('delivery_zone.deleted', $zone, ['name' => $zone->name]);

        return response()->noContent();
    }

    /**
     * Reorder zones (first match wins).
     */
    public function reorder(ReorderZonesRequest $request, ReorderDeliveryZones $reorder): Response
    {
        $reorder->handle($request->validated('ids'));

        return response()->noContent();
    }

    /**
     * Test an address.
     *
     * Detects district / thana in free text (Bangla or English) and returns the matching zone and charge.
     *
     * @return array{data: array<string, mixed>}
     */
    public function test(TestAddressRequest $request, TestDeliveryAddress $test): array
    {
        return ['data' => $test->handle($request->validated('address'))];
    }

    /**
     * Districts and thanas.
     *
     * Keys used for `district` / `area` on orders and zone `areas`, with Bangla and English labels.
     *
     * @return array{data: array<string, mixed>}
     */
    public function geo(): array
    {
        return ['data' => BdGeo::options()];
    }
}
