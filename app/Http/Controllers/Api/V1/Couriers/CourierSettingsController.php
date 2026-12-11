<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Couriers;

use App\Actions\Couriers\CourierSettingsPage;
use App\Actions\Couriers\SaveRoutingRules;
use App\Actions\Couriers\SimulateRouting;
use App\Actions\Couriers\UpdateCourierRates;
use App\Actions\Couriers\UpdateCourierSettings;
use App\Http\Controllers\Controller;
use App\Http\Requests\Couriers\SaveRoutingRulesRequest;
use App\Http\Requests\Couriers\UpdateCourierRatesRequest;
use App\Http\Requests\Couriers\UpdateCourierSettingsRequest;
use App\Http\Resources\Couriers\CourierRateResource;
use App\Http\Resources\Couriers\CourierSettingResource;
use App\Http\Resources\Couriers\RoutingRuleResource;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Gate;

/**
 * Couriers & delivery settings: overview, smart routing rules, rate card, booking defaults and fraud-check options.
 *
 * @tags Couriers
 */
class CourierSettingsController extends Controller
{
    /**
     * Couriers overview.
     *
     * KPIs (30 days), connected + available couriers, fraud-check usage, routing rules, rate card and settings —
     * everything the Couriers & delivery settings screen shows.
     *
     * @return array{data: array<string, mixed>}
     */
    public function overview(CourierSettingsPage $page): array
    {
        Gate::authorize('access-workspace');

        return ['data' => $page->handle()];
    }

    /** Update booking defaults and fraud-check options. */
    public function update(UpdateCourierSettingsRequest $request, UpdateCourierSettings $update): CourierSettingResource
    {
        return CourierSettingResource::make($update->handle($request->validated()));
    }

    /**
     * Save routing rules.
     *
     * Replaces the ordered list (first match wins). Conditions: `zone` (params.zones), `district` (params.districts),
     * `weight_or_value` (params.weight_grams_gt / value_minor_gt), `cod_above` (params.cod_minor_gt),
     * `success_below` (params.rate_lt, BDCourier %), `default`. Actions: `book`, `advance_then_book`, `team_call`, `hold`.
     */
    public function rules(SaveRoutingRulesRequest $request, SaveRoutingRules $save): AnonymousResourceCollection
    {
        return RoutingRuleResource::collection($save->handle($request->validated('rules')));
    }

    /**
     * Test routing on the last 30 days.
     *
     * Replays the current rules on the last 30 days of orders: matches per rule and per courier (no writes).
     *
     * @return array{data: array<string, mixed>}
     */
    public function simulate(SimulateRouting $simulate): array
    {
        Gate::authorize('manage-workspace');

        return ['data' => $simulate->handle()];
    }

    /** Update the rate card (0.5 kg charges per zone). */
    public function rates(UpdateCourierRatesRequest $request, UpdateCourierRates $update): AnonymousResourceCollection
    {
        return CourierRateResource::collection($update->handle($request->validated('rates')));
    }
}
