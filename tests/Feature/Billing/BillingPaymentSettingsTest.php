<?php

declare(strict_types=1);

use App\Enums\Billing\BillingPaymentStatus;
use App\Enums\MemberRole;
use App\Events\Billing\OrderAdvancePaid;
use App\Models\Order;
use App\Models\Payment;
use App\Models\PaymentSetting;
use App\Models\Workspace;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Http;

require_once __DIR__.'/BillingHelpers.php';

beforeEach(fn () => billing_plans());

it('shows and updates the customer payment methods (owner/admin only)', function (): void {
    [, $ws] = $this->apiAsMember(MemberRole::Owner);

    $this->getJson('/api/v1/payment-settings')->assertOk()
        ->assertJsonPath('data.methods.cod.enabled', true)
        ->assertJsonPath('data.rules.advance_mode', 'outside_dhaka');

    $this->patchJson('/api/v1/payment-settings', [
        'methods' => ['bkash' => ['enabled' => true, 'number' => '01712345678'], 'card' => ['enabled' => true]],
        'rules' => ['advance_mode' => 'all', 'fraud_threshold' => 60],
        'credentials' => ['bkash' => ['app_key' => 'k', 'app_secret' => 's', 'username' => 'u', 'password' => 'p']],
    ])->assertOk()
        ->assertJsonPath('data.methods.bkash.enabled', true)
        ->assertJsonPath('data.methods.bkash.connected', true)
        ->assertJsonPath('data.methods.card.enabled', false) // Phase 2
        ->assertJsonPath('data.rules.advance_mode', 'all')
        ->assertJsonPath('data.gateways.bkash', true)
        ->assertJsonMissingPath('data.credentials');

    $this->patchJson('/api/v1/payment-settings', ['rules' => ['advance_mode' => 'sometimes'], 'methods' => ['bkash' => ['number' => '123']]])
        ->assertStatus(422)->assertJsonValidationErrors(['rules.advance_mode', 'methods.bkash.number']);
});

it('denies agents editing payment methods', function (): void {
    $this->apiAsMember(MemberRole::Agent);
    $this->patchJson('/api/v1/payment-settings', ['rules' => ['advance_mode' => 'all']])->assertForbidden();
});

it('creates an order advance link, sends the customer to bKash with the merchant keys and settles it', function (): void {
    Event::fake([OrderAdvancePaid::class]);
    Cache::flush();
    [$user, $ws] = $this->apiAsMember(MemberRole::Agent);
    $order = CurrentWorkspace::runAs($ws, function () {
        PaymentSetting::current()->forceFill([
            'methods' => ['bkash' => ['enabled' => true, 'number' => '01712345678']],
            'credentials' => ['bkash' => ['app_key' => 'MERCHANTKEY', 'app_secret' => 's', 'username' => 'u', 'password' => 'p', 'sandbox' => true]],
        ])->save();

        return Order::factory()->create(['delivery_charge_minor' => 12000, 'total_minor' => 332000]);
    });

    $res = $this->postJson("/api/v1/orders/{$order->id}/payment-link")->assertCreated()
        ->assertJsonPath('data.amount_minor', 12000)
        ->assertJsonPath('data.purpose', 'order_advance');
    $url = $res->json('url');
    $tran = $res->json('data.tran_id');
    expect($url)->toEndWith("/pay/{$tran}");
    // Same order + amount reuses the open link.
    $this->postJson("/api/v1/orders/{$order->id}/payment-link")->assertJsonPath('data.tran_id', $tran);

    Http::fake([
        '*/token/grant' => Http::response(['id_token' => 'MTOKEN']),
        '*/checkout/create' => Http::response(['statusCode' => '0000', 'paymentID' => 'PAYADV', 'bkashURL' => 'https://bkash.test/pay']),
        '*/checkout/execute' => Http::response(['transactionStatus' => 'Completed', 'trxID' => 'ADV1', 'amount' => '120.00']),
    ]);
    CurrentWorkspace::clear();
    auth()->forgetGuards();

    $this->get("/pay/{$tran}")->assertRedirect('https://bkash.test/pay');
    Http::assertSent(fn ($r) => str_contains($r->url(), '/create') && ($r->header('X-APP-Key')[0] ?? null) === 'MERCHANTKEY');

    $this->get("/billing/callbacks/bkash/{$tran}?paymentID=PAYADV&status=success")->assertRedirect(route('billing.pay.done', ['tranId' => $tran]));

    $payment = CurrentWorkspace::bypass(fn () => Payment::query()->where('tran_id', $tran)->sole());
    expect($payment->status)->toBe(BillingPaymentStatus::Paid);
    Event::assertDispatched(OrderAdvancePaid::class, fn ($e) => $e->payment->order_id === $order->id);
});

it('refuses a link when the method is off and 404s another workspace order', function (): void {
    $other = Workspace::factory()->create();
    $foreign = CurrentWorkspace::runAs($other, fn () => Order::factory()->create());
    [, $ws] = $this->apiAsMember(MemberRole::Owner);
    $order = CurrentWorkspace::runAs($ws, fn () => Order::factory()->create(['delivery_charge_minor' => 12000, 'total_minor' => 50000]));

    $this->postJson("/api/v1/orders/{$order->id}/payment-link", ['method' => 'nagad'])->assertStatus(422)->assertJson(['code' => 'PAYMENT_METHOD_DISABLED']);
    $this->postJson("/api/v1/orders/{$foreign->id}/payment-link")->assertNotFound();
});
