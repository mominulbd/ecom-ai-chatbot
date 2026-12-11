<?php

declare(strict_types=1);

use App\Enums\Billing\BillingPaymentStatus;
use App\Enums\Billing\SubscriptionStatus;
use App\Enums\MemberRole;
use App\Models\Invoice;
use App\Models\Payment;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Notification;

require_once __DIR__.'/BillingHelpers.php';

beforeEach(function (): void {
    billing_plans();
    Notification::fake();
});

function ssl_fake(array $validation): void
{
    Http::fake([
        '*/gwprocess/v4/api.php' => Http::response(['status' => 'SUCCESS', 'sessionkey' => 'SESS123', 'GatewayPageURL' => 'https://sandbox.sslcommerz.com/EasyCheckOut/SESS123']),
        '*/validator/api/validationserverAPI.php*' => Http::response($validation),
    ]);
}

it('starts a Nagad plan checkout on SSLCommerz and redirects to the hosted page', function (): void {
    ssl_fake([]);
    [, $ws] = $this->actingAsMember(MemberRole::Owner);

    $this->post('/billing/checkout', ['purpose' => 'plan', 'plan_key' => 'starter', 'billing_cycle' => 'monthly', 'method' => 'nagad'])
        ->assertRedirect('https://sandbox.sslcommerz.com/EasyCheckOut/SESS123');

    $payment = Payment::query()->forWorkspace($ws)->sole();
    expect($payment->status)->toBe(BillingPaymentStatus::Pending)
        ->and($payment->amount_minor)->toBe(99900)
        ->and($payment->gateway_ref)->toBe('SESS123');

    Http::assertSent(fn ($r) => str_contains($r->url(), 'gwprocess') && $r['multi_card_name'] === 'nagad' && $r['total_amount'] === '999.00' && $r['tran_id'] === $payment->tran_id);
});

it('settles a validated IPN once (idempotent) and activates the plan with an invoice', function (): void {
    [, $ws] = $this->member(MemberRole::Owner);
    $payment = CurrentWorkspace::runAs($ws, fn () => Payment::query()->create([
        'purpose' => 'plan', 'gateway' => 'sslcommerz', 'method' => 'card', 'amount_minor' => 249900,
        'plan_key' => 'growth', 'billing_cycle' => 'monthly', 'tran_id' => 'EACTEST0001',
    ]));
    CurrentWorkspace::clear();
    ssl_fake(['status' => 'VALID', 'tran_id' => 'EACTEST0001', 'amount' => '2499.00', 'currency_type' => 'BDT', 'bank_tran_id' => 'BANK1', 'card_type' => 'VISA-Dutch Bangla', 'card_no' => '432149XXXXXX4421']);

    $this->post('/billing/callbacks/sslcommerz/ipn', ['tran_id' => 'EACTEST0001', 'val_id' => 'VAL1', 'status' => 'VALID'])->assertOk()->assertJson(['status' => 'paid']);
    $this->post('/billing/callbacks/sslcommerz/ipn', ['tran_id' => 'EACTEST0001', 'val_id' => 'VAL1', 'status' => 'VALID'])->assertOk();

    $payment->refresh();
    expect($payment->status)->toBe(BillingPaymentStatus::Paid)
        ->and($payment->payer_label)->toBe('Visa ••4421')
        ->and(Invoice::query()->forWorkspace($ws)->count())->toBe(1);
    $sub = billing_sub($ws);
    expect($sub->status)->toBe(SubscriptionStatus::Active)->and($sub->ai_replies_quota)->toBe(5000);
});

it('fails the payment when the validation API rejects it or the tran_id does not match', function (): void {
    [, $ws] = $this->member();
    $payment = CurrentWorkspace::runAs($ws, fn () => Payment::query()->create([
        'purpose' => 'topup', 'gateway' => 'sslcommerz', 'method' => 'nagad', 'amount_minor' => 100000, 'credits' => 2500, 'tran_id' => 'EACTEST0002',
    ]));
    CurrentWorkspace::clear();
    ssl_fake(['status' => 'VALID', 'tran_id' => 'SOMETHING-ELSE', 'amount' => '1000.00']);

    $this->post('/billing/callbacks/sslcommerz/ipn', ['tran_id' => 'EACTEST0002', 'val_id' => 'VAL2', 'status' => 'VALID'])->assertOk();

    expect($payment->refresh()->status)->toBe(BillingPaymentStatus::Failed)
        ->and(billing_sub($ws)->credit_balance)->toBe(0);
});

it('rejects an underpaid amount', function (): void {
    [, $ws] = $this->member();
    $payment = CurrentWorkspace::runAs($ws, fn () => Payment::query()->create([
        'purpose' => 'topup', 'gateway' => 'sslcommerz', 'method' => 'card', 'amount_minor' => 100000, 'credits' => 2500, 'tran_id' => 'EACTEST0003',
    ]));
    CurrentWorkspace::clear();
    ssl_fake(['status' => 'VALID', 'tran_id' => 'EACTEST0003', 'amount' => '10.00']);

    $this->post('/billing/callbacks/sslcommerz/ipn', ['tran_id' => 'EACTEST0003', 'val_id' => 'VAL3', 'status' => 'VALID'])->assertOk();
    expect($payment->refresh()->status)->toBe(BillingPaymentStatus::Failed);
});

it('handles success and cancel redirects without a session and answers 404 for unknown transactions', function (): void {
    [, $ws] = $this->member();
    $payment = CurrentWorkspace::runAs($ws, fn () => Payment::query()->create([
        'purpose' => 'topup', 'gateway' => 'sslcommerz', 'method' => 'card', 'amount_minor' => 25000, 'credits' => 500, 'tran_id' => 'EACTEST0004',
    ]));
    CurrentWorkspace::clear();

    $this->post('/billing/callbacks/sslcommerz/cancel', ['tran_id' => 'EACTEST0004', 'status' => 'CANCELLED'])
        ->assertRedirect(route('billing.payments.show', $payment));
    expect($payment->refresh()->status)->toBe(BillingPaymentStatus::Cancelled);

    $this->post('/billing/callbacks/sslcommerz/ipn', ['tran_id' => 'NOPE', 'val_id' => 'X', 'status' => 'VALID'])->assertNotFound();
});

it('rejects an IPN with a bad signature', function (): void {
    [, $ws] = $this->member();
    CurrentWorkspace::runAs($ws, fn () => Payment::query()->create([
        'purpose' => 'topup', 'gateway' => 'sslcommerz', 'method' => 'card', 'amount_minor' => 25000, 'credits' => 500, 'tran_id' => 'EACTEST0005',
    ]));
    CurrentWorkspace::clear();

    $this->post('/billing/callbacks/sslcommerz/ipn', ['tran_id' => 'EACTEST0005', 'val_id' => 'X', 'status' => 'VALID', 'verify_sign' => 'bad', 'verify_key' => 'tran_id,val_id'])
        ->assertStatus(400);
});

it('maps a gateway outage to PAYMENT_GATEWAY_UNAVAILABLE', function (): void {
    Http::fake(['*' => Http::response(['status' => 'FAILED', 'failedreason' => 'Store Credential Error'])]);
    $this->apiAsMember(MemberRole::Owner);

    $this->postJson('/api/v1/billing/checkout', ['purpose' => 'topup', 'credits' => 500, 'method' => 'card'])
        ->assertStatus(502)->assertJson(['code' => 'PAYMENT_GATEWAY_UNAVAILABLE']);
});
