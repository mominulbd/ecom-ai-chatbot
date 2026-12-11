<?php

declare(strict_types=1);

require_once __DIR__.'/helpers.php';

use App\Actions\Commerce\CreateOrder;
use App\Enums\MemberRole;
use App\Enums\OrderSource;
use App\Models\DeliveryZone;
use App\Models\Order;
use App\Models\Product;
use App\Models\Workspace;
use App\Support\Tenancy\CurrentWorkspace;
use Inertia\Testing\AssertableInertia as Assert;

function webOrderPayload(string $variantId, array $extra = []): array
{
    return array_merge([
        'customer_name' => 'রাকিব হাসান', 'customer_phone' => '01712-345678', 'shipping_address' => 'বাসা ৪৫/বি, রোড ১২',
        'district' => 'dhaka', 'area' => 'dhanmondi', 'items' => [['variant_id' => $variantId, 'quantity' => 1]],
    ], $extra);
}

it('renders every commerce page for an owner', function (): void {
    [, $ws] = $this->actingAsMember();
    commerceZones($ws);
    $p = commerceProduct($ws);

    $this->get('/products')->assertOk()->assertInertia(fn (Assert $page) => $page->component('commerce/products/index')->has('products.data', 1));
    $this->get('/products/create')->assertOk()->assertInertia(fn (Assert $page) => $page->component('commerce/products/edit'));
    $this->get("/products/{$p->id}/edit")->assertOk()->assertInertia(fn (Assert $page) => $page->component('commerce/products/edit')->where('product.data.id', $p->id));
    $this->get('/products/categories')->assertOk()->assertInertia(fn (Assert $page) => $page->component('commerce/products/categories'));
    $this->get('/products/import')->assertOk()->assertInertia(fn (Assert $page) => $page->component('commerce/products/import'));
    $this->get('/inventory')->assertOk()->assertInertia(fn (Assert $page) => $page->component('commerce/inventory/index'));
    $this->get('/orders/delivery-zones')->assertOk()->assertInertia(fn (Assert $page) => $page->component('commerce/delivery-zones/index')->has('zones.data', 2));
    $this->get('/orders')->assertOk()->assertInertia(fn (Assert $page) => $page->component('commerce/orders/index'));
    $this->get('/orders/create')->assertOk()->assertInertia(fn (Assert $page) => $page->component('commerce/orders/form'));
});

it('creates an order from the web form and shows it', function (): void {
    [, $ws] = $this->actingAsMember(MemberRole::Agent);
    commerceZones($ws);
    $v = commerceProduct($ws)->variants[0];

    $this->post('/orders', webOrderPayload($v->id, ['status' => 'confirmed']))->assertRedirect()->assertSessionHas('toast');
    $order = CurrentWorkspace::runAs($ws, fn () => Order::query()->sole());
    expect($order->total_minor)->toBe(496000);
    expect($v->refresh()->reserved_qty)->toBe(1);

    $this->get("/orders/{$order->id}")->assertOk()->assertInertia(fn (Assert $page) => $page->component('commerce/orders/show')->where('order.data.id', $order->id));
    $this->get("/orders/{$order->id}/invoice")->assertOk()->assertInertia(fn (Assert $page) => $page->component('commerce/orders/invoice'));
    $this->post("/orders/{$order->id}/status", ['status' => 'cancelled', 'note' => 'কাস্টমার বাতিল করেছে'])->assertRedirect();
    expect($order->refresh()->status->value)->toBe('cancelled')->and($v->refresh()->reserved_qty)->toBe(0);
});

it('validates the web order and product forms', function (): void {
    [, $ws] = $this->actingAsMember();
    commerceZones($ws);

    $this->from('/orders/create')->post('/orders', ['customer_phone' => '123', 'items' => []])
        ->assertRedirect('/orders/create')->assertSessionHasErrors(['customer_phone', 'items']);
    $this->from('/products/create')->post('/products', ['name' => '', 'variants' => []])
        ->assertRedirect('/products/create')->assertSessionHasErrors(['name']);
});

it('saves a product and adjusts stock from the web', function (): void {
    [, $ws] = $this->actingAsMember();
    $p = commerceProduct($ws, stock: ['লাল' => 2]);
    $v = $p->variants[0];

    $this->post('/inventory/adjust', ['reason' => 'restock', 'mode' => 'add', 'items' => [['variant_id' => $v->id, 'quantity' => 5]]])
        ->assertRedirect()->assertSessionHas('toast');
    expect($v->refresh()->stock_qty)->toBe(7);

    $this->post('/products', [
        'name' => 'নতুন কুর্তি', 'status' => 'active', 'price_minor' => 120000, 'option_names' => [],
        'variants' => [['title' => 'Default', 'sku' => 'NEW-1', 'price_minor' => 120000, 'stock_qty' => 3, 'is_active' => true, 'options' => []]],
    ])->assertRedirect();
    expect(CurrentWorkspace::runAs($ws, fn () => Product::query()->where('name', 'নতুন কুর্তি')->exists()))->toBeTrue();
});

it('returns 404 for another workspace\'s records on web routes', function (): void {
    $other = Workspace::factory()->create();
    commerceZones($other);
    $p = commerceProduct($other);
    $zone = CurrentWorkspace::runAs($other, fn () => DeliveryZone::query()->first());
    [, $ws] = $this->actingAsMember();
    $order = CurrentWorkspace::runAs($other, fn () => app(CreateOrder::class)->handle($other, null, webOrderPayload($p->variants[0]->id), OrderSource::Manual));

    $this->get("/products/{$p->id}/edit")->assertNotFound();
    $this->get("/orders/{$order->id}")->assertNotFound();
    $this->get("/orders/{$order->id}/invoice")->assertNotFound();
    $this->post("/orders/{$order->id}/status", ['status' => 'confirmed'])->assertNotFound();
    $this->patch("/orders/delivery-zones/{$zone->id}", ['name' => 'x'])->assertNotFound();
    $this->delete("/products/{$p->id}")->assertNotFound();
});

it('denies agents the catalog and settings management routes', function (): void {
    [, $ws] = $this->actingAsMember(MemberRole::Agent);
    commerceZones($ws);
    $p = commerceProduct($ws);
    $zone = CurrentWorkspace::runAs($ws, fn () => DeliveryZone::query()->first());

    $this->get('/products')->assertOk()->assertInertia(fn (Assert $page) => $page->where('can.manage', false));
    $this->get('/products/create')->assertForbidden();
    $this->get('/products/import')->assertForbidden();
    $this->delete("/products/{$p->id}")->assertForbidden();
    $this->post('/products/categories', ['name' => 'শাড়ি'])->assertForbidden();
    $this->post('/inventory/adjust', ['reason' => 'restock', 'mode' => 'add', 'items' => [['variant_id' => $p->variants[0]->id, 'quantity' => 5]]])->assertForbidden();
    $this->patch('/inventory/settings', ['free_delivery_threshold_minor' => 100])->assertForbidden();
    $this->post('/orders/delivery-zones', ['name' => 'x', 'kind' => 'area', 'charge_minor' => 100])->assertForbidden();
    $this->delete("/orders/delivery-zones/{$zone->id}")->assertForbidden();
});
