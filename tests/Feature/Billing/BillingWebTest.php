<?php

declare(strict_types=1);

use App\Enums\MemberRole;
use App\Models\Invoice;
use App\Models\Payment;
use App\Models\PaymentSetting;
use App\Models\User;
use App\Models\Workspace;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Notification;
use Inertia\Testing\AssertableInertia as Assert;

require_once __DIR__.'/BillingHelpers.php';

beforeEach(function (): void {
    billing_plans();
    Notification::fake();
});

it('renders every billing page for the owner with the shared usage prop', function (): void {
    [, $ws] = $this->actingAsMember(MemberRole::Owner);
    billing_use($ws, 312);
    Cache::flush();

    $this->get('/billing')->assertOk()->assertInertia(fn (Assert $page) => $page
        ->component('billing/overview')
        ->where('summary.subscription.status', 'trialing')
        ->where('summary.usage.ai_replies.used', 312)
        ->where('usage.used', 312)
        ->where('usage.limit', 500)
        ->where('usage.plan_name', 'Growth')
        ->has('overview.daily')
        ->has('packs', 3));

    $this->get('/billing/plans')->assertOk()->assertInertia(fn (Assert $page) => $page->component('billing/plans')->has('plans.data', 4));
    $this->get('/billing/top-up?credits=500')->assertOk()->assertInertia(fn (Assert $page) => $page
        ->component('billing/checkout')->where('selection.credits', 500)->where('quote.total_minor', 25000));
    $this->get('/billing/checkout?plan=pro&cycle=annual&coupon=EID2026')->assertOk()->assertInertia(fn (Assert $page) => $page
        ->component('billing/checkout')->where('selection.purpose', 'plan')->where('quote.total_minor', 5399100)->where('quote.coupon_status', 'applied'));
    $this->get('/billing/ledger')->assertOk()->assertInertia(fn (Assert $page) => $page->component('billing/ledger'));
    $this->get('/billing/invoices')->assertOk()->assertInertia(fn (Assert $page) => $page->component('billing/invoices'));
    $this->get('/billing/whatsapp-fees')->assertOk()->assertInertia(fn (Assert $page) => $page->component('billing/whatsapp-fees'));
    $this->get('/settings/payment-methods')->assertOk()->assertInertia(fn (Assert $page) => $page->component('billing/payment-methods'));
    $this->get('/billing/ledger/export')->assertOk()->assertHeader('content-type', 'text/csv; charset=UTF-8');
});

it('starts a manual checkout and shows the pending-verification result page', function (): void {
    [, $ws] = $this->actingAsMember(MemberRole::Owner);

    $this->post('/billing/checkout', ['purpose' => 'topup', 'credits' => 2500, 'method' => 'manual'])->assertSessionHasErrors('trx_id');
    $this->post('/billing/checkout', ['purpose' => 'topup', 'credits' => 123, 'method' => 'bkash'])->assertSessionHasErrors('credits');

    $response = $this->post('/billing/checkout', ['purpose' => 'topup', 'credits' => 2500, 'method' => 'manual', 'trx_id' => 'BKX9', 'payer_number' => '01711000789']);
    $payment = Payment::query()->forWorkspace($ws)->sole();
    $response->assertRedirect(route('billing.payments.show', $payment));

    $this->get(route('billing.payments.show', $payment))->assertOk()->assertInertia(fn (Assert $page) => $page
        ->component('billing/payment')->where('payment.status', 'pending_verification')->where('payment.amount_minor', 100000));
});

it('denies agents every billing page and setting', function (): void {
    $this->actingAsMember(MemberRole::Agent);

    foreach (['/billing', '/billing/plans', '/billing/top-up', '/billing/ledger', '/billing/invoices', '/settings/payment-methods'] as $url) {
        $this->get($url)->assertForbidden();
    }
    $this->post('/billing/checkout', ['purpose' => 'topup', 'credits' => 500, 'method' => 'bkash'])->assertForbidden();
    $this->patch('/billing/details', ['bin' => '0045678910101'])->assertForbidden();
    $this->patch('/settings/payment-methods', ['rules' => ['advance_mode' => 'all']])->assertForbidden();
});

it('404s another workspace invoice and payment', function (): void {
    $other = Workspace::factory()->create();
    [$invoice, $payment] = CurrentWorkspace::runAs($other, function () {
        $payment = Payment::query()->create(['purpose' => 'topup', 'gateway' => 'manual', 'method' => 'manual', 'amount_minor' => 25000, 'credits' => 500, 'tran_id' => 'EACOTHERWEB']);
        $invoice = Invoice::query()->create(['payment_id' => $payment->id, 'number' => 'INV-2026-12-7777', 'status' => 'paid', 'description' => 'x', 'subtotal_minor' => 1, 'vat_minor' => 0, 'total_minor' => 1, 'issued_at' => now()]);

        return [$invoice, $payment];
    });
    $this->actingAsMember(MemberRole::Owner);

    $this->get("/billing/invoices/{$invoice->id}")->assertNotFound();
    $this->get("/billing/payments/{$payment->id}")->assertNotFound();
});

it('renders an own invoice with the amount in Bangla words and saves the buyer BIN', function (): void {
    [, $ws] = $this->actingAsMember(MemberRole::Owner);
    $invoice = CurrentWorkspace::runAs($ws, fn () => Invoice::query()->create([
        'number' => 'INV-2026-12-0101', 'status' => 'paid', 'description' => 'Growth', 'subtotal_minor' => 217304, 'vat_minor' => 32596, 'total_minor' => 249900, 'issued_at' => now(),
    ]));

    $this->get("/billing/invoices/{$invoice->id}")->assertOk()->assertInertia(fn (Assert $page) => $page
        ->component('billing/invoice')->where('invoice.number', 'INV-2026-12-0101')->where('amount_in_words', fn ($w) => str_ends_with($w, 'টাকা মাত্র')));

    $this->patch('/billing/details', ['bin' => 'not-a-bin'])->assertSessionHasErrors('bin');
    $this->patch('/billing/details', ['bin' => '004567891-0101', 'address' => 'Dhanmondi'])->assertRedirect();
    expect(billing_sub($ws)->billing_details['bin'])->toBe('004567891-0101');
});

it('saves payment method settings from the web page', function (): void {
    [, $ws] = $this->actingAsMember(MemberRole::Admin);
    $this->patch('/settings/payment-methods', ['methods' => ['nagad' => ['enabled' => true, 'number' => '01812345678']]])->assertRedirect();
    expect(CurrentWorkspace::runAs($ws, fn () => PaymentSetting::current()->methodEnabled('nagad')))->toBeTrue();
});

it('serves the admin billing console to platform admins only', function (): void {
    [$owner] = $this->actingAsMember(MemberRole::Owner);
    $this->get('/admin/billing')->assertForbidden();

    $this->actingAs(User::factory()->create(['is_platform_admin' => true]));
    $this->get('/admin/billing?tab=plans')->assertOk()->assertInertia(fn (Assert $page) => $page
        ->component('admin/billing/index')->where('tab', 'plans')->has('plans.data', 4)->has('subscriptions.data'));
});
