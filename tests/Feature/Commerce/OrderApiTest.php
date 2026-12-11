<?php

declare(strict_types=1);

require_once __DIR__.'/helpers.php';

use App\Actions\Commerce\ConfirmOrderFromPostback;
use App\Actions\Commerce\CreateOrder;
use App\Enums\MemberRole;
use App\Enums\OrderSource;
use App\Events\Channels\OrderConfirmationPostback;
use App\Events\Commerce\OrderCreated;
use App\Events\Commerce\OrderUpdated;
use App\Models\Contact;
use App\Models\Order;
use App\Models\Workspace;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\Event;

function orderPayload(string $variantId, int $qty = 2, array $extra = []): array
{
    return array_merge([
        'customer_name' => 'রাকিব হাসান', 'customer_phone' => '01712-345678', 'shipping_address' => 'বাসা ৪৫/বি, রোড ১২',
        'district' => 'dhaka', 'area' => 'dhanmondi', 'items' => [['variant_id' => $variantId, 'quantity' => $qty]],
    ], $extra);
}

it('creates a confirmed order, prices it server-side and reserves stock', function (): void {
    Event::fake([OrderCreated::class]);
    [, $ws] = $this->apiAsMember(MemberRole::Agent);
    commerceZones($ws);
    $v = commerceProduct($ws)->variants[0];

    $res = $this->postJson('/api/v1/orders', orderPayload($v->id, 2, ['status' => 'confirmed', 'discount_minor' => 10000]))->assertCreated();
    $res->assertJsonPath('data.number', 1001)
        ->assertJsonPath('data.subtotal_minor', 980000)
        ->assertJsonPath('data.delivery_charge_minor', 6000)
        ->assertJsonPath('data.total_minor', 976000)
        ->assertJsonPath('data.customer.phone', '+8801712345678')
        ->assertJsonPath('data.status', 'confirmed');
    expect($v->refresh()->reserved_qty)->toBe(2)->and($v->stock_qty)->toBe(5)->and($v->available())->toBe(3);
    Event::assertDispatched(OrderCreated::class);
});

it('rejects confirming more than available stock', function (): void {
    [, $ws] = $this->apiAsMember();
    commerceZones($ws);
    $v = commerceProduct($ws)->variants[0];
    $this->postJson('/api/v1/orders', orderPayload($v->id, 9, ['status' => 'confirmed']))->assertStatus(409)->assertJsonPath('code', 'INSUFFICIENT_STOCK');
    expect(Order::query()->withoutGlobalScopes()->count())->toBe(0);
});

it('runs the status lifecycle with stock effects', function (): void {
    Event::fake([OrderCreated::class, OrderUpdated::class]);
    [, $ws] = $this->apiAsMember();
    commerceZones($ws);
    $v = commerceProduct($ws)->variants[0];
    $id = $this->postJson('/api/v1/orders', orderPayload($v->id, 2))->assertCreated()->json('data.id');
    expect($v->refresh()->reserved_qty)->toBe(0);

    $this->postJson("/api/v1/orders/$id/status", ['status' => 'confirmed'])->assertOk();
    expect($v->refresh()->reserved_qty)->toBe(2);
    $this->postJson("/api/v1/orders/$id/status", ['status' => 'packed'])->assertOk();
    $this->postJson("/api/v1/orders/$id/status", ['status' => 'shipped'])->assertOk();
    expect($v->refresh()->reserved_qty)->toBe(0)->and($v->stock_qty)->toBe(3);
    $this->postJson("/api/v1/orders/$id/status", ['status' => 'delivered'])->assertOk()->assertJsonPath('data.payment_status', 'paid');
    $this->postJson("/api/v1/orders/$id/status", ['status' => 'returned'])->assertOk()->assertJsonPath('data.payment_status', 'refunded');
    expect($v->refresh()->stock_qty)->toBe(5);
    $this->postJson("/api/v1/orders/$id/status", ['status' => 'confirmed'])->assertStatus(409)->assertJsonPath('code', 'INVALID_STATUS_TRANSITION');
    $this->getJson("/api/v1/orders/$id")->assertOk()->assertJsonCount(6, 'data.events');
    Event::assertDispatched(OrderUpdated::class, 5);
});

it('releases the reservation on cancel and requires a reason', function (): void {
    [, $ws] = $this->apiAsMember();
    commerceZones($ws);
    $v = commerceProduct($ws)->variants[0];
    $id = $this->postJson('/api/v1/orders', orderPayload($v->id, 3, ['status' => 'confirmed']))->json('data.id');
    $this->postJson("/api/v1/orders/$id/status", ['status' => 'cancelled'])->assertUnprocessable();
    $this->postJson("/api/v1/orders/$id/status", ['status' => 'cancelled', 'note' => 'কাস্টমার ফোন ধরেনি'])->assertOk();
    expect($v->refresh()->reserved_qty)->toBe(0);
});

it('edits items of a confirmed order and moves the reservation', function (): void {
    [, $ws] = $this->apiAsMember();
    commerceZones($ws);
    $v = commerceProduct($ws)->variants[0];
    $id = $this->postJson('/api/v1/orders', orderPayload($v->id, 1, ['status' => 'confirmed']))->json('data.id');
    $this->patchJson("/api/v1/orders/$id", ['items' => [['variant_id' => $v->id, 'quantity' => 4]], 'district' => 'rangpur'])
        ->assertOk()->assertJsonPath('data.delivery_charge_minor', 12000)->assertJsonPath('data.subtotal_minor', 1960000);
    expect($v->refresh()->reserved_qty)->toBe(4);
});

it('validates order input', function (): void {
    $this->apiAsMember();
    $this->postJson('/api/v1/orders', ['customer_phone' => '123'])->assertUnprocessable()
        ->assertJsonValidationErrors(['customer_name', 'customer_phone', 'shipping_address', 'items']);
});

it('quotes, lists, filters and searches orders', function (): void {
    [, $ws] = $this->apiAsMember(MemberRole::Agent);
    commerceZones($ws);
    $v = commerceProduct($ws)->variants[0];
    $this->postJson('/api/v1/orders/quote', ['district' => 'chattogram', 'items' => [['variant_id' => $v->id, 'quantity' => 6]]])
        ->assertOk()->assertJsonPath('data.delivery_charge_minor', 12000)->assertJsonCount(1, 'data.stock_issues');
    $this->postJson('/api/v1/orders', orderPayload($v->id))->assertCreated();
    $this->getJson('/api/v1/orders?q=1001')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('counts.draft', 1);
    $this->getJson('/api/v1/orders?q=01712')->assertOk()->assertJsonCount(1, 'data');
    $this->getJson('/api/v1/orders?status=shipped')->assertOk()->assertJsonCount(0, 'data');
    $this->getJson('/api/v1/orders/stats')->assertOk()->assertJsonPath('data.pending_confirmation', 1);
});

it('returns invoice data with a signed HTML url', function (): void {
    [, $ws] = $this->apiAsMember();
    commerceZones($ws);
    $v = commerceProduct($ws)->variants[0];
    $id = $this->postJson('/api/v1/orders', orderPayload($v->id))->json('data.id');
    $url = $this->getJson("/api/v1/orders/$id/invoice")->assertOk()->json('data.html_url');
    $this->app['auth']->forgetGuards();
    $this->get($url)->assertOk()->assertSee('রাকিব হাসান');
    $this->get(preg_replace('/signature=\w+/', 'signature=bad', $url))->assertForbidden();
});

it('hides other workspaces orders and denies catalog-only actions to agents', function (): void {
    $otherWs = Workspace::factory()->create();
    commerceZones($otherWs);
    $ov = commerceProduct($otherWs)->variants[0];
    $other = CurrentWorkspace::runAs($otherWs, fn () => app(CreateOrder::class)->handle($otherWs, null, orderPayload($ov->id), OrderSource::Manual));
    [, $ws] = $this->apiAsMember(MemberRole::Agent);
    $v = commerceProduct($ws)->variants[0];

    $this->getJson("/api/v1/orders/{$other->id}")->assertNotFound();
    $this->postJson("/api/v1/orders/{$other->id}/status", ['status' => 'confirmed'])->assertNotFound();
    $this->postJson('/api/v1/orders', orderPayload($ov->id))->assertUnprocessable();
    $this->postJson('/api/v1/inventory/adjust', ['reason' => 'restock', 'mode' => 'add', 'items' => [['variant_id' => $v->id, 'quantity' => 1]]])->assertForbidden();
});

it('creates AI orders as drafts and confirms them from the customer postback', function (): void {
    Event::fake([OrderCreated::class, OrderUpdated::class]);
    $ws = Workspace::factory()->create();
    commerceZones($ws);
    $v = commerceProduct($ws)->variants[0];
    [$order, $contact] = CurrentWorkspace::runAs($ws, function () use ($ws, $v) {
        $contact = Contact::query()->create(['display_name' => 'নুসরাত', 'phone' => '+8801819224466']);
        $order = app(CreateOrder::class)->handle($ws, null, orderPayload($v->id, 1, ['status' => 'confirmed', 'contact_id' => $contact->id]), OrderSource::Ai);

        return [$order, $contact];
    });
    expect($order->status->value)->toBe('draft')->and($order->created_by_type->value)->toBe('ai')->and($v->refresh()->reserved_qty)->toBe(0);

    event(new OrderConfirmationPostback($order->id, $contact->id, $ws->id));
    expect($order->refresh()->status->value)->toBe('confirmed')->and($order->confirmation_method)->toBe('button')->and($v->refresh()->reserved_qty)->toBe(1);

    // A different contact cannot confirm.
    $o2 = CurrentWorkspace::runAs($ws, fn () => app(CreateOrder::class)->handle($ws, null, orderPayload($v->id, 1, ['contact_id' => $contact->id]), OrderSource::Ai));
    $stranger = CurrentWorkspace::runAs($ws, fn () => Contact::query()->create(['display_name' => 'X']));
    CurrentWorkspace::runAs($ws, fn () => app(ConfirmOrderFromPostback::class)->handle($o2->id, $stranger));
    expect($o2->refresh()->status->value)->toBe('draft');
});
