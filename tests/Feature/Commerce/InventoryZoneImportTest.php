<?php

declare(strict_types=1);

require_once __DIR__.'/helpers.php';

use App\Enums\MemberRole;
use App\Models\DeliveryZone;
use App\Models\ProductVariant;
use App\Models\StockWaitlist;
use App\Models\Workspace;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Http\UploadedFile;

it('adjusts stock in add and set modes and logs movements', function (): void {
    [, $ws] = $this->apiAsMember();
    $p = commerceProduct($ws);
    [$red, $blue] = [$p->variants[0], $p->variants[1]];
    CurrentWorkspace::runAs($ws, fn () => StockWaitlist::query()->create(['product_id' => $p->id, 'variant_id' => $blue->id]));

    $this->postJson('/api/v1/inventory/adjust', ['reason' => 'restock', 'mode' => 'add', 'note' => 'চালান #CH-2291', 'items' => [
        ['variant_id' => $red->id, 'quantity' => 10], ['variant_id' => $blue->id, 'quantity' => 4],
    ]])->assertOk()->assertJsonPath('data.units', 14)->assertJsonPath('data.waitlisted', 1);
    $this->postJson('/api/v1/inventory/adjust', ['reason' => 'correction', 'mode' => 'set', 'items' => [['variant_id' => $red->id, 'quantity' => 7]]])->assertOk();
    expect($red->refresh()->stock_qty)->toBe(7)->and($blue->refresh()->stock_qty)->toBe(4);
    $this->postJson('/api/v1/inventory/adjust', ['reason' => 'damage', 'mode' => 'add', 'items' => [['variant_id' => $red->id, 'quantity' => -99]]])
        ->assertUnprocessable()->assertJsonPath('code', 'NEGATIVE_STOCK');
    $this->postJson('/api/v1/inventory/adjust', ['reason' => 'sale', 'mode' => 'add', 'items' => [['variant_id' => $red->id, 'quantity' => 1]]])->assertUnprocessable();

    $this->getJson('/api/v1/inventory/movements')->assertOk()->assertJsonPath('data.0.reason', 'correction');
    $this->getJson('/api/v1/inventory?tab=low')->assertOk();
    $this->getJson('/api/v1/inventory/summary')->assertOk()->assertJsonPath('data.kpis.on_hand', 11);
});

it('updates stock rules (owner) but not as agent', function (): void {
    $this->apiAsMember();
    $this->patchJson('/api/v1/commerce/settings', ['stock_rules' => ['allow_oversell' => true], 'invoice_size' => 'a4'])
        ->assertOk()->assertJsonPath('data.stock_rules.allow_oversell', true)->assertJsonPath('data.invoice_size', 'a4');
    $this->patchJson('/api/v1/commerce/settings', ['invoice_size' => 'a3'])->assertUnprocessable();
});

it('manages delivery zones, resolves by area and tests addresses', function (): void {
    [, $ws] = $this->apiAsMember();
    commerceZones($ws);
    $sub = $this->postJson('/api/v1/delivery-zones', ['kind' => 'area', 'name' => 'সাব-এরিয়া', 'areas' => ['savar', 'keraniganj', 'gazipur'], 'charge_minor' => 10000, 'min_days' => 2, 'max_days' => 2])
        ->assertCreated()->json('data.id');
    $this->postJson('/api/v1/delivery-zones', ['kind' => 'inside_dhaka', 'name' => 'x', 'charge_minor' => 1])->assertUnprocessable();
    $this->postJson('/api/v1/delivery-zones/test', ['address' => 'হেমায়েতপুর বাসস্ট্যান্ডের পাশে, সাভার, ঢাকা'])
        ->assertOk()->assertJsonPath('data.thana', 'savar')->assertJsonPath('data.area', 'hemayetpur')->assertJsonPath('data.zone.id', $sub);
    $this->postJson('/api/v1/delivery-zones/test', ['address' => 'House 4, Dhanmondi 27'])->assertOk()->assertJsonPath('data.zone.charge_minor', 6000);
    $this->postJson('/api/v1/delivery-zones/test', ['address' => 'কাজীপাড়া বাজার, রংপুর'])->assertOk()->assertJsonPath('data.zone.charge_minor', 12000);
    $this->getJson('/api/v1/delivery-zones')->assertOk()->assertJsonCount(3, 'data');
    $this->getJson('/api/v1/delivery-zones/geo')->assertOk()->assertJsonCount(64, 'data.districts');
    $this->deleteJson("/api/v1/delivery-zones/$sub")->assertNoContent();
});

it('denies zone changes to agents and hides other workspaces zones', function (): void {
    $other = Workspace::factory()->create();
    commerceZones($other);
    $zone = CurrentWorkspace::runAs($other, fn () => DeliveryZone::query()->first());
    $this->apiAsMember(MemberRole::Agent);
    $this->postJson('/api/v1/delivery-zones', ['kind' => 'area', 'name' => 'x', 'charge_minor' => 1])->assertForbidden();
    $this->getJson("/api/v1/delivery-zones/{$zone->id}")->assertNotFound();
});

it('previews and imports a Bangla CSV, upserting by SKU', function (): void {
    [, $ws] = $this->apiAsMember();
    commerceProduct($ws, 'পুরনো', ['লাল' => 1]);
    $sku = CurrentWorkspace::runAs($ws, fn () => ProductVariant::query()->first()->sku);
    $csv = "\xEF\xBB\xBFনাম,এসকেইউ,দাম,স্টক,অপশন1_নাম,অপশন1_মান\n"
        ."সুতি থ্রি-পিস,TP-1-M,\"১,৪৫০\",১২,সাইজ,M\n"
        ."সুতি থ্রি-পিস,TP-1-L,৳1450,৮,সাইজ,L\n"
        ."লেদার বেল্ট,BL-1,650,অনেক,,\n"
        .",HB-2,450,20,,\n"
        ."পুরনো,$sku,৫০০ টাকা,30,রং,লাল\n";
    $file = fn () => UploadedFile::fake()->createWithContent('stock.csv', $csv);

    $preview = $this->post('/api/v1/products/import/preview', ['file' => $file()], ['Accept' => 'application/json'])->assertOk();
    $preview->assertJsonPath('summary.valid', 3)->assertJsonPath('summary.invalid', 2)->assertJsonPath('summary.update', 1)->assertJsonPath('rows.0.price_minor', 145000);

    $this->post('/api/v1/products/import', ['file' => $file()], ['Accept' => 'application/json'])->assertCreated()
        ->assertJsonPath('data.status', 'completed')->assertJsonPath('data.created_count', 1)->assertJsonPath('data.updated_count', 1);
    $this->getJson('/api/v1/products?q=TP-1')->assertOk()->assertJsonPath('data.0.variant_count', 2);
    expect(CurrentWorkspace::runAs($ws, fn () => ProductVariant::query()->where('sku', $sku)->first()->stock_qty))->toBe(30);
    $this->get('/api/v1/products/import/template')->assertOk()->assertHeader('content-type', 'text/csv; charset=UTF-8');
});
