<?php

declare(strict_types=1);

require_once __DIR__.'/helpers.php';

use App\Enums\MemberRole;
use App\Models\Product;
use App\Models\StockMovement;
use App\Models\Workspace;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

it('creates a product with a colour × size variant matrix', function (): void {
    $this->apiAsMember();

    $res = $this->postJson('/api/v1/products', [
        'name' => 'সুতি থ্রি-পিস', 'name_en' => 'Cotton three-piece', 'option_names' => ['রং', 'সাইজ'],
        'ai_facts' => [['label' => 'কাপড়', 'value' => 'সুতি'], ['label' => 'রিটার্ন নীতি', 'value' => '৩ দিন']],
        'variants' => [
            ['sku' => 'TP-BL-M', 'options' => ['রং' => 'নীল', 'সাইজ' => 'M'], 'price_minor' => 145000, 'stock_qty' => 14],
            ['sku' => 'TP-BL-L', 'options' => ['রং' => 'নীল', 'সাইজ' => 'L'], 'price_minor' => 145000, 'stock_qty' => 6],
        ],
    ])->assertCreated();

    $res->assertJsonPath('data.variant_count', 2)
        ->assertJsonPath('data.variants.0.title', 'নীল / M')
        ->assertJsonPath('data.price_minor', 145000)
        ->assertJsonPath('data.stock.on_hand', 20);
    expect(StockMovement::query()->withoutGlobalScopes()->count())->toBe(2);
});

it('creates a single-variant product from price + stock', function (): void {
    $this->apiAsMember();
    $this->postJson('/api/v1/products', ['name' => 'লেদার ওয়ালেট', 'price_minor' => 95000, 'stock_qty' => 3])
        ->assertCreated()->assertJsonPath('data.variant_count', 1)->assertJsonPath('data.variants.0.title', 'Default');
});

it('validates product input', function (): void {
    $this->apiAsMember();
    $this->postJson('/api/v1/products', ['name' => ''])->assertUnprocessable()->assertJsonValidationErrors(['name', 'price_minor']);
    $this->postJson('/api/v1/products', ['name' => 'X', 'option_names' => ['রং'], 'variants' => [
        ['options' => ['রং' => 'লাল'], 'price_minor' => 100], ['options' => ['রং' => 'লাল'], 'price_minor' => 100],
    ]])->assertUnprocessable()->assertJsonPath('code', 'VALIDATION_FAILED');
});

it('updates variants, keeps ids and logs stock corrections', function (): void {
    [, $ws] = $this->apiAsMember();
    $p = commerceProduct($ws);
    [$red, $blue] = [$p->variants[0], $p->variants[1]];

    $this->patchJson("/api/v1/products/{$p->id}", ['variants' => [
        ['id' => $red->id, 'sku' => $red->sku, 'options' => ['রং' => 'লাল'], 'price_minor' => 500000, 'stock_qty' => 9],
        ['options' => ['রং' => 'সবুজ'], 'price_minor' => 500000, 'stock_qty' => 2],
    ]])->assertOk()->assertJsonPath('data.variant_count', 2);

    expect($red->refresh()->stock_qty)->toBe(9)->and($blue->refresh()->trashed())->toBeTrue();
});

it('lists, filters and searches products with cursor pagination', function (): void {
    [, $ws] = $this->apiAsMember(MemberRole::Agent);
    commerceProduct($ws, 'জামদানি শাড়ি', ['লাল' => 0]);
    commerceProduct($ws, 'পাঞ্জাবি', ['সাদা' => 20]);

    $this->getJson('/api/v1/products?per_page=1')->assertOk()->assertJsonCount(1, 'data')->assertJsonStructure(['meta' => ['next_cursor'], 'counts']);
    $this->getJson('/api/v1/products?stock=out')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.name', 'জামদানি শাড়ি');
    $this->getJson('/api/v1/products/search?q='.urlencode('পাঞ্জাবি'))->assertOk()->assertJsonPath('data.0.name', 'পাঞ্জাবি');
});

it('returns variant availability (on hand minus reserved)', function (): void {
    [, $ws] = $this->apiAsMember();
    $p = commerceProduct($ws);
    $p->variants[0]->forceFill(['reserved_qty' => 2])->save();
    $this->getJson("/api/v1/variants/{$p->variants[0]->id}/availability")->assertOk()
        ->assertJsonPath('data.available', 3)->assertJsonPath('data.price_minor', 490000);
});

it('uploads a product image to S3', function (): void {
    Storage::fake('s3');
    config(['filesystems.disks.s3.bucket' => 'ecom']);
    [, $ws] = $this->apiAsMember();
    $p = commerceProduct($ws);
    $this->post("/api/v1/products/{$p->id}/images", ['file' => UploadedFile::fake()->image('saree.jpg', 600, 800)], ['Accept' => 'application/json'])
        ->assertCreated()->assertJsonStructure(['data' => ['id', 'url']]);
    expect(Storage::disk('s3')->allFiles())->toHaveCount(1);
});

it('denies agents from editing the catalog', function (): void {
    [, $ws] = $this->apiAsMember(MemberRole::Agent);
    $p = commerceProduct($ws);
    $this->postJson('/api/v1/products', ['name' => 'X', 'price_minor' => 100])->assertForbidden();
    $this->patchJson("/api/v1/products/{$p->id}", ['name' => 'Y'])->assertForbidden();
    $this->deleteJson("/api/v1/products/{$p->id}")->assertForbidden();
});

it('hides other workspaces products (404)', function (): void {
    $other = commerceProduct(Workspace::factory()->create());
    $this->apiAsMember();
    $this->getJson("/api/v1/products/{$other->id}")->assertNotFound();
    $this->patchJson("/api/v1/products/{$other->id}", ['name' => 'x'])->assertNotFound();
    expect(Product::query()->withoutGlobalScopes()->find($other->id)->name)->toBe('জামদানি শাড়ি');
});
