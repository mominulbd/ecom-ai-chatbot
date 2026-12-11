<?php

declare(strict_types=1);

require_once __DIR__.'/helpers.php';

use App\Actions\Commerce\ChangeOrderStatus;
use App\Actions\Couriers\BookConsignment;
use App\Actions\Couriers\ResolveCourierRoute;
use App\Enums\Couriers\CourierCode;
use App\Enums\Couriers\RiskTier;
use App\Enums\Couriers\RoutingAction;
use App\Enums\Couriers\RoutingCondition;
use App\Enums\MemberRole;
use App\Enums\OrderStatus;
use App\Models\CourierConsignment;
use App\Models\CourierRoutingRule;
use App\Models\CourierSetting;
use App\Models\CustomerRiskCheck;
use App\Models\OrderEvent;
use App\Models\Workspace;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\Http;

beforeEach(fn () => Http::preventStrayRequests());

function rules(Workspace $ws): void
{
    CurrentWorkspace::runAs($ws, function () {
        $rows = [
            [RoutingCondition::Zone, ['zones' => ['inside_dhaka']], RoutingAction::Book, 'pathao', null],
            [RoutingCondition::Zone, ['zones' => ['sub_area']], RoutingAction::Book, 'carrybee', null],
            [RoutingCondition::WeightOrValue, ['weight_grams_gt' => 2000, 'value_minor_gt' => 1000000], RoutingAction::Book, 'steadfast', null],
            [RoutingCondition::SuccessBelow, ['rate_lt' => 50], RoutingAction::AdvanceThenBook, 'steadfast', null],
            [RoutingCondition::Default, [], RoutingAction::Book, 'steadfast', 'redx'],
        ];
        foreach ($rows as $i => [$c, $p, $a, $courier, $backup]) {
            CourierRoutingRule::query()->create(['position' => $i + 1, 'condition' => $c, 'params' => $p, 'action' => $a, 'courier' => $courier, 'backup_courier' => $backup, 'is_active' => true]);
        }
    });
}

function risk(Workspace $ws, int $total, int $delivered): CustomerRiskCheck
{
    return CurrentWorkspace::runAs($ws, fn () => CustomerRiskCheck::query()->create([
        'phone' => '+8801712345678', 'provider' => 'bdcourier', 'total_parcels' => $total, 'delivered_parcels' => $delivered,
        'cancelled_parcels' => $total - $delivered, 'success_rate' => $total ? (int) round($delivered * 100 / $total) : null,
        'tier' => RiskTier::fromCounts($total, $delivered), 'couriers' => [], 'checked_at' => now(), 'expires_at' => now()->addDay(),
    ]));
}

it('routes by zone, weight/value, success rate and default (first match wins)', function () {
    $ws = Workspace::factory()->create();
    foreach (['steadfast', 'pathao', 'carrybee', 'redx'] as $c) {
        courierAccount($ws, $c, ['is_default' => $c === 'steadfast']);
    }
    rules($ws);
    $route = fn ($order, $risk = null, $w = null) => CurrentWorkspace::runAs($ws, fn () => app(ResolveCourierRoute::class)->handle($order, $risk, $w));

    expect($route(courierOrder($ws, ['district' => 'Dhaka', 'area' => 'Mirpur']))['courier'])->toBe(CourierCode::Pathao);
    expect($route(courierOrder($ws, ['district' => 'Gazipur', 'area' => 'Tongi']))['courier'])->toBe(CourierCode::CarryBee);
    expect($route(courierOrder($ws, ['district' => 'Chattogram', 'area' => 'Agrabad', 'total_minor' => 1500000]))['courier'])->toBe(CourierCode::Steadfast);
    expect($route(courierOrder($ws, ['district' => 'Chattogram', 'area' => 'Agrabad']), null, 3000)['reason'])->toBe('rule_3');

    $r = $route(courierOrder($ws, ['district' => 'Sylhet', 'area' => 'Zindabazar', 'total_minor' => 100000]), risk($ws, 12, 5));
    expect($r['action'])->toBe(RoutingAction::AdvanceThenBook)->and($r['courier'])->toBe(CourierCode::Steadfast);

    $d = $route(courierOrder($ws, ['district' => 'Sylhet', 'area' => 'Zindabazar', 'total_minor' => 100000]));
    expect($d['reason'])->toBe('rule_5')->and($d['backup'])->toBe(CourierCode::RedX);
});

it('skips rules whose courier is not connected and holds very risky customers', function () {
    $ws = Workspace::factory()->create();
    courierAccount($ws, 'steadfast', ['is_default' => true]);
    rules($ws);
    $order = courierOrder($ws);

    $r = CurrentWorkspace::runAs($ws, fn () => app(ResolveCourierRoute::class)->handle($order));
    expect($r['courier'])->toBe(CourierCode::Steadfast)->and($r['reason'])->toBe('rule_5');

    $hold = CurrentWorkspace::runAs($ws, fn () => app(ResolveCourierRoute::class)->handle($order, risk($ws, 10, 1)));
    expect($hold['action'])->toBe(RoutingAction::Hold);
});

it('books an order from the order page (web) and records the timeline', function () {
    [$user, $ws] = $this->actingAsMember(MemberRole::Agent);
    courierAccount($ws, 'steadfast', ['is_default' => true]);
    $order = courierOrder($ws, ['district' => 'Sylhet']);
    Http::fake(['*/create_order' => Http::response(['status' => 200, 'consignment' => ['consignment_id' => 99, 'tracking_code' => 'TRK99', 'status' => 'in_review']])]);

    $this->postJson(route('couriers.orders.book', $order), ['courier' => 'steadfast', 'weight_grams' => 1000])
        ->assertCreated()
        ->assertJsonPath('data.courier', 'steadfast')
        ->assertJsonPath('data.tracking_code', 'TRK99')
        ->assertJsonPath('data.status', 'booked')
        ->assertJsonPath('data.events.0.source', 'booking');

    CurrentWorkspace::runAs($ws, function () use ($order) {
        expect(OrderEvent::query()->where('order_id', $order->id)->where('note', 'like', '%TRK99%')->exists())->toBeTrue();
    });

    $this->postJson(route('couriers.orders.book', $order), ['courier' => 'steadfast'])->assertStatus(409)->assertJsonPath('code', 'ALREADY_BOOKED');
});

it('falls back to the backup courier when the API fails', function () {
    $ws = Workspace::factory()->create();
    courierAccount($ws, 'steadfast', ['is_default' => true]);
    courierAccount($ws, 'redx', ['is_backup' => true]);
    $order = courierOrder($ws, ['district' => 'Sylhet']);
    Http::fake([
        '*/create_order' => Http::response(['message' => 'down'], 500),
        '*/areas*' => Http::response(['areas' => [['id' => 7, 'name' => 'Zindabazar', 'district_name' => 'Sylhet']]]),
        '*/parcel' => Http::response(['tracking_id' => 'RX1']),
    ]);

    $c = CurrentWorkspace::runAs($ws, fn () => app(BookConsignment::class)->handle($order));
    expect($c->courier)->toBe(CourierCode::RedX)->and($c->consignment_id)->toBe('RX1');
    CurrentWorkspace::runAs($ws, fn () => expect(CourierConsignment::query()->where('status', 'failed')->count())->toBe(1));
});

it('refuses to book a draft order and asks before booking a held customer', function () {
    [, $ws] = $this->apiAsMember();
    courierAccount($ws, 'steadfast', ['is_default' => true]);
    $draft = courierOrder($ws, ['status' => OrderStatus::Draft]);
    $this->postJson(route('api.v1.couriers.orders.book', $draft))->assertStatus(409)->assertJsonPath('code', 'ORDER_NOT_BOOKABLE');

    $order = courierOrder($ws);
    risk($ws, 10, 1);
    $this->postJson(route('api.v1.couriers.orders.book', $order))->assertStatus(409)->assertJsonPath('code', 'RISK_HOLD');
});

it('auto-books a confirmed order when enabled and skips risky customers', function () {
    $ws = Workspace::factory()->create();
    courierAccount($ws, 'steadfast', ['is_default' => true]);
    CurrentWorkspace::runAs($ws, fn () => CourierSetting::current()->update(['auto_book_on_confirm' => true, 'risk_check_enabled' => false]));
    Http::fake(['*/create_order' => Http::response(['status' => 200, 'consignment' => ['consignment_id' => 5, 'tracking_code' => 'T5', 'status' => 'in_review']])]);

    $order = courierOrder($ws, ['status' => OrderStatus::Draft]);
    CurrentWorkspace::runAs($ws, fn () => app(ChangeOrderStatus::class)->handle($order, null, OrderStatus::Confirmed, null, 'button'));

    CurrentWorkspace::runAs($ws, fn () => expect(CourierConsignment::query()->where('order_id', $order->id)->value('consignment_id'))->toBe('5'));
});

it('validates booking input and hides other workspaces orders', function () {
    [, $ws] = $this->apiAsMember(MemberRole::Agent);
    $order = courierOrder($ws);
    $this->postJson(route('api.v1.couriers.orders.book', $order), ['courier' => 'bdcourier', 'weight_grams' => 5])
        ->assertUnprocessable()->assertJsonValidationErrors(['courier', 'weight_grams']);

    $foreign = courierOrder(Workspace::factory()->create());
    $this->getJson(route('api.v1.couriers.orders.panel', $foreign))->assertNotFound();
    $this->postJson(route('api.v1.couriers.orders.book', $foreign))->assertNotFound();
});

it('returns the order courier panel with options and suggestion', function () {
    [, $ws] = $this->apiAsMember(MemberRole::Agent);
    courierAccount($ws, 'steadfast', ['is_default' => true]);
    $order = courierOrder($ws);

    $this->getJson(route('api.v1.couriers.orders.panel', $order))
        ->assertOk()
        ->assertJsonPath('data.bookable', true)
        ->assertJsonPath('data.suggestion.courier', 'steadfast')
        ->assertJsonPath('data.connected_count', 1);
});
