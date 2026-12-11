<?php

declare(strict_types=1);

require_once __DIR__.'/helpers.php';

use App\Actions\Couriers\SyncConsignmentStatus;
use App\Enums\Couriers\ConsignmentStatus;
use App\Enums\MemberRole;
use App\Enums\OrderStatus;
use App\Models\CourierAccount;
use App\Models\CourierConsignment;
use App\Models\Order;
use App\Models\Workspace;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\Http;

beforeEach(fn () => Http::preventStrayRequests());

function consignment(Workspace $ws, CourierAccount $acc, Order $order, ConsignmentStatus $status = ConsignmentStatus::Booked): CourierConsignment
{
    return CurrentWorkspace::runAs($ws, fn () => CourierConsignment::query()->create([
        'order_id' => $order->id, 'courier_account_id' => $acc->id, 'courier' => $acc->courier, 'consignment_id' => '1424107',
        'tracking_code' => 'TRK', 'invoice' => 'ORD-'.$order->number, 'status' => $status, 'cod_amount_minor' => 100000, 'booked_at' => now(),
    ]));
}

it('applies a Steadfast webhook: consignment delivered and the order goes confirmed → shipped → delivered', function () {
    $ws = Workspace::factory()->create();
    $acc = courierAccount($ws);
    $order = courierOrder($ws);
    $c = consignment($ws, $acc, $order);
    $secret = $acc->credential('webhook_secret');

    $payload = ['notification_type' => 'delivery_status', 'consignment_id' => 1424107, 'invoice' => 'ORD-'.$order->number, 'status' => 'delivered', 'delivery_charge' => 100, 'updated_at' => '2026-12-11 10:00:00'];
    $this->withToken($secret)->postJson('/webhooks/couriers/steadfast', $payload)->assertStatus(202)->assertJsonPath('status', 'ok');
    $this->withToken($secret)->postJson('/webhooks/couriers/steadfast', $payload)->assertStatus(202); // duplicate delivery

    CurrentWorkspace::runAs($ws, function () use ($c, $order) {
        $c->refresh();
        expect($c->status)->toBe(ConsignmentStatus::Delivered)
            ->and($c->delivery_charge_minor)->toBe(10000)
            ->and($c->events()->count())->toBe(1)
            ->and($order->refresh()->status)->toBe(OrderStatus::Delivered)
            ->and($order->events()->pluck('to_status')->map->value->all())->toContain('shipped', 'delivered');
    });
});

it('rejects webhooks without a valid account secret', function () {
    $ws = Workspace::factory()->create();
    courierAccount($ws);
    $this->withToken('nope')->postJson('/webhooks/couriers/steadfast', ['consignment_id' => 1, 'status' => 'delivered'])->assertUnauthorized();
    $this->postJson('/webhooks/couriers/unknown', [])->assertNotFound();
});

it('answers the Pathao integration handshake with the required header', function () {
    $ws = Workspace::factory()->create();
    $acc = courierAccount($ws, 'pathao');
    $this->withHeader('X-PATHAO-Signature', $acc->credential('webhook_secret'))
        ->postJson('/webhooks/couriers/pathao', ['event' => 'webhook_integration'])
        ->assertStatus(202)
        ->assertHeader('X-Pathao-Merchant-Webhook-Integration-Secret', config('couriers.pathao.webhook_integration_secret'));
});

it('maps a Pathao return to a returned order without regressing on late events', function () {
    $ws = Workspace::factory()->create();
    $acc = courierAccount($ws, 'pathao');
    $order = courierOrder($ws, ['status' => OrderStatus::Shipped]);
    $c = consignment($ws, $acc, $order, ConsignmentStatus::InTransit);
    $c->forceFill(['consignment_id' => 'DL1'])->saveQuietly();
    $sig = $acc->credential('webhook_secret');

    $this->withHeader('X-PATHAO-Signature', $sig)->postJson('/webhooks/couriers/pathao', ['event' => 'order.returned', 'consignment_id' => 'DL1', 'timestamp' => '1'])->assertStatus(202);
    $this->withHeader('X-PATHAO-Signature', $sig)->postJson('/webhooks/couriers/pathao', ['event' => 'order.in-transit', 'consignment_id' => 'DL1', 'timestamp' => '0'])->assertStatus(202);

    CurrentWorkspace::runAs($ws, function () use ($c, $order) {
        expect($c->refresh()->status)->toBe(ConsignmentStatus::Returned)
            ->and($c->events()->count())->toBe(2)
            ->and($order->refresh()->status)->toBe(OrderStatus::Returned);
    });
});

it('cannot touch another workspace consignment through a webhook', function () {
    $ws = Workspace::factory()->create();
    $other = Workspace::factory()->create();
    $mine = courierAccount($ws);
    $theirs = courierAccount($other);
    $c = consignment($other, $theirs, courierOrder($other));

    $this->withToken($mine->credential('webhook_secret'))->postJson('/webhooks/couriers/steadfast', ['consignment_id' => 1424107, 'status' => 'delivered'])
        ->assertStatus(202)->assertJsonPath('status', 'unknown_consignment');
    CurrentWorkspace::runAs($other, fn () => expect($c->refresh()->status)->toBe(ConsignmentStatus::Booked));
});

it('polls the courier (track) and marks a 401 as needs re-auth', function () {
    $ws = Workspace::factory()->create();
    $acc = courierAccount($ws);
    $c = consignment($ws, $acc, courierOrder($ws, ['status' => OrderStatus::Shipped]));
    Http::fake(['*/status_by_cid/*' => Http::sequence()->push(['status' => 200, 'delivery_status' => 'hold'])->push(['message' => 'expired'], 401)]);

    CurrentWorkspace::runAs($ws, fn () => app(SyncConsignmentStatus::class)->handle($c));
    CurrentWorkspace::runAs($ws, fn () => expect($c->refresh()->status)->toBe(ConsignmentStatus::Hold));

    CurrentWorkspace::runAs($ws, fn () => app(SyncConsignmentStatus::class)->handle($c->refresh()));
    expect($acc->refresh()->status->value)->toBe('needs_reauth');
});

it('tracks and cancels over the API (Steadfast cannot cancel by API)', function () {
    [, $ws] = $this->apiAsMember(MemberRole::Agent);
    $acc = courierAccount($ws);
    $c = consignment($ws, $acc, courierOrder($ws));
    Http::fake(['*/status_by_cid/*' => Http::response(['status' => 200, 'delivery_status' => 'pending'])]);

    $this->postJson(route('api.v1.couriers.consignments.sync', $c))->assertOk()->assertJsonPath('data.status', 'in_transit');
    $this->postJson(route('api.v1.couriers.consignments.cancel', $c))->assertStatus(409)->assertJsonPath('code', 'CONSIGNMENT_NOT_CANCELLABLE');

    $c2 = CurrentWorkspace::runAs($ws, fn () => tap($c->replicate(), fn ($x) => $x->forceFill(['consignment_id' => '2', 'status' => ConsignmentStatus::Booked])->save()));
    $this->postJson(route('api.v1.couriers.consignments.cancel', $c2))->assertUnprocessable()->assertJsonPath('code', 'COURIER_NOT_SUPPORTED');
    $this->getJson(route('api.v1.couriers.consignments.index', ['order_id' => $c->order_id]))->assertOk()->assertJsonCount(2, 'data');
});
