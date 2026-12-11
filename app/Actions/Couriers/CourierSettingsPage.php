<?php

declare(strict_types=1);

namespace App\Actions\Couriers;

use App\Enums\Couriers\CourierCode;
use App\Http\Resources\Couriers\CourierAccountResource;
use App\Http\Resources\Couriers\CourierRateResource;
use App\Http\Resources\Couriers\CourierSettingResource;
use App\Http\Resources\Couriers\RiskCheckResource;
use App\Http\Resources\Couriers\RoutingRuleResource;
use App\Models\CourierAccount;
use App\Models\CourierRate;
use App\Models\CourierRoutingRule;
use App\Models\CourierSetting;
use App\Models\CustomerRiskCheck;

/**
 * Everything Settings → Couriers & delivery shows (web page props and GET /api/v1/couriers/overview).
 */
final class CourierSettingsPage
{
    public function __construct(private CourierOverview $overview) {}

    /**
     * @return array<string, mixed>
     */
    public function handle(): array
    {
        $settings = CourierSetting::current();
        $stats = $this->overview->perCourier();
        $order = ['steadfast', 'pathao', 'carrybee', 'redx', 'paperfly', 'ecourier', 'delivery_tiger', 'own_rider', 'bdcourier'];
        $accounts = CourierAccount::query()->get()
            ->sortBy(fn (CourierAccount $a) => [$a->is_default ? 0 : 1, $a->status->value === 'connected' ? 0 : 1, array_search($a->courier->value, $order, true)])
            ->values();
        $delivery = $accounts->filter(fn ($a) => $a->courier !== CourierCode::BdCourier);
        $bd = $accounts->first(fn ($a) => $a->courier === CourierCode::BdCourier);
        $connected = $delivery->map(fn ($a) => $a->courier->value)->all();
        $sample = CustomerRiskCheck::query()->where('total_parcels', '>', 0)->orderByDesc('checked_at')->first();

        return [
            'kpis' => $this->overview->kpis(),
            'accounts' => $delivery->values()->map(fn ($a) => (new CourierAccountResource($a))->withStats($stats[$a->courier->value] ?? null)->resolve())->all(),
            'available' => collect([CourierCode::Steadfast, CourierCode::Pathao, CourierCode::CarryBee, CourierCode::RedX, CourierCode::Paperfly, CourierCode::ECourier, CourierCode::DeliveryTiger, CourierCode::OwnRider])
                ->reject(fn ($c) => in_array($c->value, $connected, true))
                ->map(fn ($c) => ['courier' => $c->value, 'name' => $c->label(), 'api' => $c->hasAdapter() && $c !== CourierCode::Paperfly, 'verified' => in_array($c, [CourierCode::Steadfast, CourierCode::Pathao, CourierCode::RedX, CourierCode::OwnRider], true)])
                ->values()->all(),
            'fraud' => [
                'account' => $bd ? (new CourierAccountResource($bd))->resolve() : null,
                'stats' => $this->overview->fraud($settings->monthly_check_quota),
                'sample' => $sample ? RiskCheckResource::make($sample)->resolve() : null,
            ],
            'rules' => RoutingRuleResource::collection(CourierRoutingRule::query()->orderBy('position')->get())->resolve(),
            'rates' => CourierRateResource::collection(CourierRate::query()->get())->resolve(),
            'settings' => CourierSettingResource::make($settings)->resolve(),
            'synced_at' => CourierRate::query()->max('synced_at'),
        ];
    }
}
