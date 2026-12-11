<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Commerce;

use App\Actions\Commerce\ReorderDeliveryZones;
use App\Actions\Commerce\SaveDeliveryZone;
use App\Actions\Commerce\TestDeliveryAddress;
use App\Http\Controllers\Controller;
use App\Http\Requests\Commerce\DeliveryZoneRequest;
use App\Http\Requests\Commerce\ReorderZonesRequest;
use App\Http\Requests\Commerce\TestAddressRequest;
use App\Http\Resources\Commerce\CommerceSettingResource;
use App\Http\Resources\Commerce\DeliveryZoneResource;
use App\Models\CommerceSetting;
use App\Models\DeliveryZone;
use App\Services\Commerce\BdGeo;
use App\Support\Audit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class DeliveryZoneController extends Controller
{
    public function index(): Response
    {
        return Inertia::render('commerce/delivery-zones/index', [
            'zones' => DeliveryZoneResource::collection(DeliveryZone::query()->orderBy('position')->orderBy('created_at')->get()),
            'settings' => CommerceSettingResource::make(CommerceSetting::current()),
            'geo' => BdGeo::options(),
            'can' => ['manage' => Gate::allows('manage-workspace')],
        ]);
    }

    public function store(DeliveryZoneRequest $request, SaveDeliveryZone $save): RedirectResponse
    {
        $save->handle(null, $request->validated());

        return back()->with('toast', __('commerce.toast.zone_saved'));
    }

    public function update(DeliveryZoneRequest $request, DeliveryZone $zone, SaveDeliveryZone $save): RedirectResponse
    {
        $save->handle($zone, $request->validated());

        return back()->with('toast', __('commerce.toast.zone_saved'));
    }

    public function destroy(DeliveryZone $zone): RedirectResponse
    {
        Gate::authorize('manage-workspace');
        $zone->delete();
        Audit::record('delivery_zone.deleted', $zone, ['name' => $zone->name]);

        return back()->with('toast', __('commerce.toast.zone_deleted'));
    }

    public function reorder(ReorderZonesRequest $request, ReorderDeliveryZones $reorder): RedirectResponse
    {
        $reorder->handle($request->validated('ids'));

        return back();
    }

    public function test(TestAddressRequest $request, TestDeliveryAddress $test): JsonResponse
    {
        return response()->json($test->handle($request->validated('address')));
    }
}
