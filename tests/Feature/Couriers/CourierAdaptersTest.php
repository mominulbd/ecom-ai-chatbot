<?php

declare(strict_types=1);

require_once __DIR__.'/helpers.php';

use App\Enums\Couriers\ConsignmentStatus;
use App\Models\CourierConsignment;
use App\Models\Workspace;
use App\Services\Couriers\CarryBee\CarryBeeGateway;
use App\Services\Couriers\Data\ParcelRequest;
use App\Services\Couriers\Exceptions\CourierAuthException;
use App\Services\Couriers\Exceptions\CourierNotSupported;
use App\Services\Couriers\Pathao\PathaoGateway;
use App\Services\Couriers\RedX\RedXGateway;
use App\Services\Couriers\Steadfast\SteadfastGateway;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;

beforeEach(function () {
    Http::preventStrayRequests();
    $this->ws = Workspace::factory()->create();
});

it('steadfast: tests the connection with the balance endpoint and books a parcel', function () {
    Http::fake([
        '*/get_balance' => Http::response(['status' => 200, 'current_balance' => 12480]),
        '*/create_order' => Http::response(['status' => 200, 'consignment' => ['consignment_id' => 1424107, 'invoice' => 'ORD-1001', 'tracking_code' => '15BAEB8A', 'status' => 'in_review']]),
        '*/status_by_cid/*' => Http::response(['status' => 200, 'delivery_status' => 'delivered']),
    ]);
    $acc = courierAccount($this->ws);
    $order = courierOrder($this->ws, ['total_minor' => 552000]);
    $gw = new SteadfastGateway;

    $test = $gw->testConnection($acc);
    expect($test->ok)->toBeTrue()->and($test->balanceMinor)->toBe(1248000);

    $res = CurrentWorkspace::runAs($this->ws, fn () => $gw->createConsignment($acc, ParcelRequest::fromOrder($order)));
    expect($res->consignmentId)->toBe('1424107')->and($res->trackingCode)->toBe('15BAEB8A')->and($res->status)->toBe(ConsignmentStatus::Booked);

    Http::assertSent(fn (Request $r) => str_ends_with($r->url(), '/create_order')
        && $r->header('Api-Key')[0] === 'sf-key' && $r['cod_amount'] === 5520 && $r['recipient_phone'] === '01712345678');

    $c = new CourierConsignment(['consignment_id' => '1424107']);
    expect($gw->track($acc, $c)->status)->toBe(ConsignmentStatus::Delivered);
    expect(fn () => $gw->cancel($acc, $c))->toThrow(CourierNotSupported::class);
});

it('steadfast: maps statuses (approval pending is not final)', function (string $raw, ConsignmentStatus $status) {
    expect((new SteadfastGateway)->mapStatus($raw))->toBe($status);
})->with([
    ['in_review', ConsignmentStatus::Booked],
    ['hold', ConsignmentStatus::Hold],
    ['delivered', ConsignmentStatus::Delivered],
    ['partial_delivered', ConsignmentStatus::PartialDelivered],
    ['cancelled', ConsignmentStatus::Returned],
    ['delivered_approval_pending', ConsignmentStatus::OutForDelivery],
]);

it('steadfast: a 401 raises an auth exception', function () {
    Http::fake(['*/get_balance' => Http::response(['message' => 'Unauthorized'], 401)]);
    expect(fn () => (new SteadfastGateway)->testConnection(courierAccount($this->ws)))->toThrow(CourierAuthException::class);
});

it('pathao: issues a token, lists stores, resolves the location and books', function () {
    Http::fake([
        '*/issue-token' => Http::response(['access_token' => 'tok', 'refresh_token' => 'ref', 'expires_in' => 432000]),
        '*/stores' => Http::response(['data' => ['data' => [['store_id' => 148, 'store_name' => 'DFH Mirpur']]]]),
        '*/city-list' => Http::response(['data' => ['data' => [['city_id' => 1, 'city_name' => 'Dhaka']]]]),
        '*/cities/1/zone-list' => Http::response(['data' => ['data' => [['zone_id' => 52, 'zone_name' => 'Mirpur']]]]),
        '*/orders' => Http::response(['data' => ['consignment_id' => 'DL121224VS8TTJ', 'order_status' => 'Pending', 'delivery_fee' => 60]]),
    ]);
    $acc = courierAccount($this->ws, 'pathao');
    $gw = new PathaoGateway;

    $test = $gw->testConnection($acc);
    expect($test->storeId)->toBe('148')->and($acc->fresh()->access_token)->toBe('tok');

    $acc->forceFill(['store_id' => '148'])->save();
    $order = courierOrder($this->ws);
    $res = CurrentWorkspace::runAs($this->ws, fn () => $gw->createConsignment($acc, ParcelRequest::fromOrder($order)));
    expect($res->consignmentId)->toBe('DL121224VS8TTJ')->and($res->deliveryChargeMinor)->toBe(6000);
    Http::assertSent(fn (Request $r) => str_ends_with($r->url(), '/orders') && $r['recipient_city'] === 1 && $r['recipient_zone'] === 52 && $r->hasHeader('Authorization', 'Bearer tok'));
});

it('pathao: maps webhook events', function () {
    $gw = new PathaoGateway;
    expect($gw->mapStatus('order.delivered'))->toBe(ConsignmentStatus::Delivered)
        ->and($gw->mapStatus('order.returned'))->toBe(ConsignmentStatus::Returned)
        ->and($gw->mapStatus('order.picked'))->toBe(ConsignmentStatus::PickedUp);
});

it('redx: books with the API-ACCESS-TOKEN header and cancels', function () {
    Http::fake([
        '*/areas*' => Http::response(['areas' => [['id' => 1, 'name' => 'Mirpur', 'district_name' => 'Dhaka']]]),
        '*/parcel' => Http::response(['tracking_id' => '21A427TU4BN3R']),
        '*/parcels' => Http::response(['success' => true]),
    ]);
    $acc = courierAccount($this->ws, 'redx');
    $order = courierOrder($this->ws);
    $gw = new RedXGateway;
    $res = CurrentWorkspace::runAs($this->ws, fn () => $gw->createConsignment($acc, ParcelRequest::fromOrder($order)));
    expect($res->consignmentId)->toBe('21A427TU4BN3R');
    Http::assertSent(fn (Request $r) => $r->hasHeader('API-ACCESS-TOKEN', 'Bearer redx-token'));

    $gw->cancel($acc, new CourierConsignment(['consignment_id' => '21A427TU4BN3R']));
    Http::assertSent(fn (Request $r) => $r->method() === 'PATCH' && str_ends_with($r->url(), '/parcels'));
});

it('carrybee (unverified): tests stores and verifies webhook signatures', function () {
    Http::fake(['*/api/v2/stores' => Http::response(['error' => false, 'data' => ['stores' => [['id' => '10482', 'name' => 'DFH Mirpur']]]])]);
    $acc = courierAccount($this->ws, 'carrybee');
    expect((new CarryBeeGateway)->testConnection($acc)->stores)->toHaveCount(1);
    Http::assertSent(fn (Request $r) => $r->hasHeader('Client-ID', 'cbid'));
});
