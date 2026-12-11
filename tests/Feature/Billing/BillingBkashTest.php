<?php

declare(strict_types=1);

use App\Enums\Billing\BillingPaymentStatus;
use App\Enums\MemberRole;
use App\Models\CreditLedgerEntry;
use App\Models\Payment;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Notification;

require_once __DIR__.'/BillingHelpers.php';

beforeEach(function (): void {
    billing_plans();
    Notification::fake();
    Cache::flush();
});

function bkash_fake(array $execute, ?array $query = null): void
{
    Http::fake([
        '*/tokenized/checkout/token/grant' => Http::response(['id_token' => 'TOKEN', 'expires_in' => 3600, 'statusCode' => '0000']),
        '*/tokenized/checkout/create' => Http::response(['statusCode' => '0000', 'paymentID' => 'TR0011PAY', 'bkashURL' => 'https://sandbox.payment.bkash.com/?paymentId=TR0011PAY']),
        '*/tokenized/checkout/execute' => Http::response($execute),
        '*/tokenized/checkout/payment/status' => Http::response($query ?? ['transactionStatus' => 'Initiated']),
    ]);
}

it('runs the bKash tokenized flow: grant, create, callback, execute → credits added', function (): void {
    bkash_fake(['statusCode' => '0000', 'transactionStatus' => 'Completed', 'trxID' => 'BK7Q4LP', 'amount' => '1000.00', 'customerMsisdn' => '01711000789']);
    [, $ws] = $this->actingAsMember(MemberRole::Owner);

    $this->post('/billing/checkout', ['purpose' => 'topup', 'credits' => 2500, 'method' => 'bkash'])
        ->assertRedirect('https://sandbox.payment.bkash.com/?paymentId=TR0011PAY');

    $payment = Payment::query()->forWorkspace($ws)->sole();
    Http::assertSent(fn ($r) => str_contains($r->url(), '/create') && $r['amount'] === '1000.00' && $r['mode'] === '0011' && $r->header('Authorization')[0] === 'TOKEN');

    $this->get("/billing/callbacks/bkash/{$payment->tran_id}?paymentID=TR0011PAY&status=success")
        ->assertRedirect(route('billing.payments.show', $payment));
    // Double callback: no double credit.
    $this->get("/billing/callbacks/bkash/{$payment->tran_id}?paymentID=TR0011PAY&status=success");

    $payment->refresh();
    expect($payment->status)->toBe(BillingPaymentStatus::Paid)
        ->and($payment->gateway_trx_id)->toBe('BK7Q4LP')
        ->and($payment->payer_label)->toBe('bKash · 01711-***789')
        ->and(billing_sub($ws)->credit_balance)->toBe(2500)
        ->and(CreditLedgerEntry::query()->forWorkspace($ws)->where('type', 'topup')->count())->toBe(1);
});

it('falls back to a status query when execute does not complete', function (): void {
    bkash_fake(['statusCode' => '2117', 'statusMessage' => 'Payment execution already been called before'], ['transactionStatus' => 'Completed', 'trxID' => 'BKQ1', 'amount' => '250.00']);
    [, $ws] = $this->actingAsMember(MemberRole::Owner);
    $this->post('/billing/checkout', ['purpose' => 'topup', 'credits' => 500, 'method' => 'bkash']);
    $payment = Payment::query()->forWorkspace($ws)->sole();

    $this->get("/billing/callbacks/bkash/{$payment->tran_id}?paymentID=TR0011PAY&status=success");
    expect($payment->refresh()->status)->toBe(BillingPaymentStatus::Paid)->and($payment->gateway_trx_id)->toBe('BKQ1');
});

it('marks cancelled and failed callbacks', function (): void {
    bkash_fake([]);
    [, $ws] = $this->actingAsMember(MemberRole::Owner);
    $this->post('/billing/checkout', ['purpose' => 'topup', 'credits' => 500, 'method' => 'bkash']);
    $payment = Payment::query()->forWorkspace($ws)->sole();

    $this->get("/billing/callbacks/bkash/{$payment->tran_id}?paymentID=TR0011PAY&status=cancel");
    expect($payment->refresh()->status)->toBe(BillingPaymentStatus::Cancelled)
        ->and(billing_sub($ws)->credit_balance)->toBe(0);
});

it('404s a callback whose paymentID does not match', function (): void {
    bkash_fake([]);
    [, $ws] = $this->actingAsMember(MemberRole::Owner);
    $this->post('/billing/checkout', ['purpose' => 'topup', 'credits' => 500, 'method' => 'bkash']);
    $payment = Payment::query()->forWorkspace($ws)->sole();

    $this->get("/billing/callbacks/bkash/{$payment->tran_id}?paymentID=OTHER&status=success")->assertNotFound();
});
