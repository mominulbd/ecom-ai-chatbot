<?php

declare(strict_types=1);

require_once __DIR__.'/helpers.php';

use App\Actions\Couriers\CheckCustomerRisk;
use App\Enums\Couriers\RiskTier;
use App\Enums\MemberRole;
use App\Enums\OrderStatus;
use App\Models\Contact;
use App\Models\CourierSetting;
use App\Models\CustomerRiskCheck;
use App\Models\Workspace;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\Http;

beforeEach(fn () => Http::preventStrayRequests());

it('maps success rates and refusals to tiers', function (int $total, int $delivered, int $refusals, bool $newCaution, RiskTier $tier) {
    expect(RiskTier::fromCounts($total, $delivered, $refusals, $newCaution))->toBe($tier);
})->with([
    'safe 80%+' => [10, 8, 0, true, RiskTier::Safe],
    'caution 50-79' => [10, 7, 0, true, RiskTier::Caution],
    'risky 20-49' => [12, 5, 0, true, RiskTier::Risky],
    'hold <20' => [10, 1, 0, true, RiskTier::Hold],
    'hold 3+ refusals' => [20, 19, 3, true, RiskTier::Hold],
    'new = caution' => [0, 0, 0, true, RiskTier::New],
    'new = safe when off' => [0, 0, 0, false, RiskTier::Safe],
]);

it('checks a phone with BDCourier and caches it for 24 hours', function () {
    $ws = Workspace::factory()->create();
    courierAccount($ws, 'bdcourier');
    Http::fake(['*/courier-check' => Http::response(bdcourierResponse(12, 5))]);

    $check = CurrentWorkspace::runAs($ws, fn () => app(CheckCustomerRisk::class)->handle('01712345678'));
    expect($check->tier)->toBe(RiskTier::Risky)->and($check->success_rate)->toBe(42)->and($check->phone)->toBe('+8801712345678');

    CurrentWorkspace::runAs($ws, fn () => app(CheckCustomerRisk::class)->handle('+8801712345678'));
    Http::assertSentCount(1);

    CurrentWorkspace::runAs($ws, fn () => app(CheckCustomerRisk::class)->handle('01712345678', refresh: true));
    Http::assertSentCount(2);
    Http::assertSent(fn ($r) => $r['phone'] === '01712345678' && $r->hasHeader('Authorization', 'Bearer bdc-key'));
});

it('holds a customer with 3+ returns at this merchant even with a good network record', function () {
    $ws = Workspace::factory()->create();
    courierAccount($ws, 'bdcourier');
    foreach (range(1, 3) as $i) {
        courierOrder($ws, ['status' => OrderStatus::Returned]);
    }
    Http::fake(['*/courier-check' => Http::response(bdcourierResponse(20, 19))]);

    expect(CurrentWorkspace::runAs($ws, fn () => app(CheckCustomerRisk::class)->handle('01712345678'))->tier)->toBe(RiskTier::Hold);
});

it('treats a new customer as safe when "new customer = caution" is off', function () {
    $ws = Workspace::factory()->create();
    courierAccount($ws, 'bdcourier');
    CurrentWorkspace::runAs($ws, fn () => CourierSetting::current()->update(['new_customer_caution' => false]));
    Http::fake(['*/courier-check' => Http::response(bdcourierResponse(0, 0))]);

    expect(CurrentWorkspace::runAs($ws, fn () => app(CheckCustomerRisk::class)->handle('01712345678'))->tier)->toBe(RiskTier::Safe);
});

it('checks risk by contact over the web and mobile API', function () {
    [, $ws] = $this->apiAsMember(MemberRole::Agent);
    courierAccount($ws, 'bdcourier');
    $contact = CurrentWorkspace::runAs($ws, fn () => Contact::factory()->create(['phone' => '+8801812345678']));
    Http::fake(['*/courier-check' => Http::response(bdcourierResponse(17, 12))]);

    $this->postJson(route('api.v1.couriers.risk.check'), ['contact_id' => $contact->id])
        ->assertOk()
        ->assertJsonPath('data.tier', 'caution')
        ->assertJsonPath('data.phone_local', '01812345678')
        ->assertJsonPath('data.contact_id', $contact->id)
        ->assertJsonPath('meta.enabled', true);

    $this->getJson(route('api.v1.couriers.risk.contact', $contact))->assertOk()->assertJsonPath('data.success_rate', 71);
    $this->postJson(route('api.v1.couriers.risk.check'), ['phone' => '12345'])->assertUnprocessable()->assertJsonValidationErrors('phone');
});

it('reports a missing BDCourier connection', function () {
    [, $ws] = $this->apiAsMember();
    config(['couriers.bdcourier.api_key' => null]);

    $this->postJson(route('api.v1.couriers.risk.check'), ['phone' => '01712345678'])->assertStatus(424)->assertJsonPath('code', 'RISK_PROVIDER_NOT_CONNECTED');
});

it('does not leak another workspace risk checks', function () {
    [, $ws] = $this->apiAsMember();
    $other = Workspace::factory()->create();
    $contact = CurrentWorkspace::runAs($other, fn () => Contact::factory()->create(['phone' => '+8801912345678']));
    CurrentWorkspace::runAs($other, fn () => CustomerRiskCheck::query()->create([
        'phone' => '+8801912345678', 'provider' => 'bdcourier', 'total_parcels' => 1, 'delivered_parcels' => 1, 'cancelled_parcels' => 0,
        'success_rate' => 100, 'tier' => RiskTier::Safe, 'couriers' => [], 'checked_at' => now(), 'expires_at' => now()->addDay(),
    ]));

    $this->getJson(route('api.v1.couriers.risk.contact', $contact))->assertNotFound();
    $this->getJson(route('api.v1.couriers.risk.phone', ['phone' => '01912345678']))->assertOk()->assertJsonPath('data', null);
});
