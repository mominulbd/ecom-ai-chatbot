<?php

declare(strict_types=1);

require_once __DIR__.'/helpers.php';

use App\Enums\MemberRole;
use App\Models\CourierAccount;
use App\Models\CourierRoutingRule;
use App\Models\Workspace;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\Http;
use Inertia\Testing\AssertableInertia as Assert;

beforeEach(fn () => Http::preventStrayRequests());

it('renders the couriers settings page with deferred data', function () {
    config(['inertia.ssr.enabled' => false]);
    [, $ws] = $this->actingAsMember();
    courierAccount($ws, 'steadfast', ['is_default' => true, 'key_hint' => 'sf_••••ey']);

    $this->get(route('couriers.index'))->assertOk()->assertInertia(fn (Assert $p) => $p
        ->component('settings/couriers')
        ->where('canManage', true)
        ->missing('couriers')
        ->loadDeferredProps(fn (Assert $r) => $r->has('couriers.accounts', 1)->where('couriers.accounts.0.courier', 'steadfast')->has('couriers.kpis')));
});

it('connects Steadfast after a passing test and never returns credentials', function () {
    [, $ws] = $this->apiAsMember();
    Http::fake(['*/get_balance' => Http::response(['status' => 200, 'current_balance' => 500])]);

    $res = $this->postJson(route('api.v1.couriers.accounts.store'), ['courier' => 'steadfast', 'api_key' => 'live-key-123456', 'secret_key' => 'top-secret'])
        ->assertCreated()
        ->assertJsonPath('data.status', 'connected')
        ->assertJsonPath('data.is_default', true)
        ->assertJsonPath('data.balance_minor', 50000)
        ->assertJsonPath('data.last_test.ok', true);

    expect($res->getContent())->not->toContain('top-secret')->not->toContain('live-key-123456');
    expect($res->json('meta.webhook_secret'))->toBeString();
    $raw = DB::table('courier_accounts')->value('credentials');
    expect($raw)->not->toContain('top-secret');
});

it('does not save a courier whose test fails', function () {
    $this->apiAsMember();
    Http::fake(['*/get_balance' => Http::response(['message' => 'Invalid key'], 401)]);

    $this->postJson(route('api.v1.couriers.accounts.store'), ['courier' => 'steadfast', 'api_key' => 'x', 'secret_key' => 'y'])
        ->assertUnprocessable()->assertJsonPath('code', 'COURIER_TEST_FAILED');
});

it('validates connect input', function () {
    $this->apiAsMember();
    $this->postJson(route('api.v1.couriers.accounts.store'), ['courier' => 'dhl'])->assertUnprocessable()->assertJsonValidationErrors('courier');
    $this->postJson(route('api.v1.couriers.accounts.store'), ['courier' => 'steadfast'])->assertUnprocessable()->assertJsonPath('code', 'VALIDATION_FAILED');
});

it('stores the last test result (401 → needs re-auth)', function () {
    [, $ws] = $this->apiAsMember();
    $acc = courierAccount($ws, 'redx');
    Http::fake(['*/pickup/stores' => Http::response(['message' => 'token expired'], 401)]);

    $this->postJson(route('api.v1.couriers.accounts.test', $acc))
        ->assertOk()
        ->assertJsonPath('data.status', 'needs_reauth')
        ->assertJsonPath('data.last_test.ok', false);
});

it('lets only owners/admins configure couriers', function () {
    [, $ws] = $this->apiAsMember(MemberRole::Agent);
    $acc = courierAccount($ws);

    $this->getJson(route('api.v1.couriers.accounts.index'))->assertOk()->assertJsonCount(1, 'data');
    $this->postJson(route('api.v1.couriers.accounts.store'), ['courier' => 'steadfast', 'api_key' => 'a', 'secret_key' => 'b'])->assertForbidden();
    $this->patchJson(route('api.v1.couriers.settings.update'), ['auto_select' => false])->assertForbidden();
    $this->deleteJson(route('api.v1.couriers.accounts.destroy', $acc))->assertForbidden();
    $this->putJson(route('api.v1.couriers.rules.update'), ['rules' => []])->assertForbidden();
});

it('saves routing rules in order and updates zone rules from courier zones', function () {
    [, $ws] = $this->apiAsMember();
    courierAccount($ws, 'steadfast', ['is_default' => true]);
    $cb = courierAccount($ws, 'carrybee');

    $this->putJson(route('api.v1.couriers.rules.update'), ['rules' => [
        ['condition' => 'zone', 'params' => ['zones' => ['inside_dhaka']], 'action' => 'book', 'courier' => 'steadfast'],
        ['condition' => 'default', 'action' => 'book', 'courier' => 'steadfast'],
    ]])->assertOk()->assertJsonCount(2, 'data')->assertJsonPath('data.1.condition', 'default');

    $this->putJson(route('api.v1.couriers.rules.update'), ['rules' => [['condition' => 'zone', 'action' => 'book']]])
        ->assertUnprocessable()->assertJsonValidationErrors('rules.0.courier');

    $this->patchJson(route('api.v1.couriers.accounts.update', $cb), ['zones' => ['sub_area']])->assertOk();
    CurrentWorkspace::runAs($ws, function () {
        $rules = CourierRoutingRule::query()->orderBy('position')->get();
        expect($rules)->toHaveCount(3)
            ->and($rules[1]->courier->value)->toBe('carrybee')
            ->and($rules[2]->condition->value)->toBe('default');
    });
});

it('updates booking defaults and returns the overview', function () {
    [, $ws] = $this->apiAsMember();
    $this->patchJson(route('api.v1.couriers.settings.update'), ['auto_book_on_confirm' => true, 'default_weight_grams' => 1000])
        ->assertOk()->assertJsonPath('data.default_weight_grams', 1000);
    $this->patchJson(route('api.v1.couriers.settings.update'), ['default_weight_grams' => 5])->assertUnprocessable();
    $this->getJson(route('api.v1.couriers.overview'))->assertOk()->assertJsonPath('data.settings.auto_book_on_confirm', true)->assertJsonStructure(['data' => ['kpis', 'accounts', 'available', 'fraud', 'rules', 'rates']]);
});

it('isolates courier accounts between workspaces', function () {
    $this->apiAsMember();
    $foreign = courierAccount(Workspace::factory()->create());

    $this->getJson(route('api.v1.couriers.accounts.index'))->assertOk()->assertJsonCount(0, 'data');
    $this->postJson(route('api.v1.couriers.accounts.test', $foreign))->assertNotFound();
    $this->patchJson(route('api.v1.couriers.accounts.update', $foreign), ['usage_label' => 'x'])->assertNotFound();
    expect(CourierAccount::withoutGlobalScopes()->count())->toBe(1);
});
