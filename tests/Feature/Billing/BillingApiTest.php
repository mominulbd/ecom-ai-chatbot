<?php

declare(strict_types=1);

use App\Enums\MemberRole;
use App\Models\Invoice;
use App\Models\Payment;
use App\Models\Workspace;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\Notification;

require_once __DIR__.'/BillingHelpers.php';

beforeEach(function (): void {
    billing_plans();
    Notification::fake();
});

function billing_foreign_payment(): Payment
{
    $other = Workspace::factory()->create();

    return CurrentWorkspace::runAs($other, fn () => Payment::query()->create([
        'purpose' => 'topup', 'gateway' => 'manual', 'method' => 'manual', 'status' => 'paid', 'amount_minor' => 25000, 'credits' => 500, 'tran_id' => 'EACOTHER01',
    ]));
}

it('returns plan, pass, usage and entitlements to any member', function (): void {
    $foreign = billing_foreign_payment();
    [, $ws] = $this->apiAsMember(MemberRole::Agent);
    billing_use($ws, 120);

    $this->getJson('/api/v1/billing')->assertOk()
        ->assertJsonPath('data.subscription.status', 'trialing')
        ->assertJsonPath('data.plan.key', 'growth')
        ->assertJsonPath('data.usage.ai_replies.used', 120)
        ->assertJsonPath('data.usage.ai_replies.limit', 500)
        ->assertJsonPath('data.entitlements.ai_reply', true);

    $this->getJson('/api/v1/billing/plans')->assertOk()->assertJsonCount(4, 'data')->assertJsonPath('data.2.price_minor', 249900);
    $this->getJson('/api/v1/billing/packs')->assertOk()->assertJsonPath('data.1.credits', 2500);
});

it('denies agents billing management', function (): void {
    $this->apiAsMember(MemberRole::Agent);
    $this->postJson('/api/v1/billing/checkout', ['purpose' => 'topup', 'credits' => 500, 'method' => 'manual', 'trx_id' => 'X'])->assertForbidden();
    $this->getJson('/api/v1/billing/invoices')->assertForbidden();
    $this->getJson('/api/v1/billing/payments')->assertForbidden();
});

it('validates checkout input', function (): void {
    $this->apiAsMember(MemberRole::Owner);
    $this->postJson('/api/v1/billing/checkout', ['purpose' => 'topup', 'credits' => 123, 'method' => 'paypal'])
        ->assertStatus(422)->assertJsonValidationErrors(['credits', 'method']);
    $this->postJson('/api/v1/billing/checkout', ['purpose' => 'plan', 'method' => 'manual'])
        ->assertStatus(422)->assertJsonValidationErrors(['plan_key', 'trx_id']);
});

it('quotes VAT-inclusive prices with a promo code', function (): void {
    $this->apiAsMember(MemberRole::Owner);
    $this->postJson('/api/v1/billing/quote', ['purpose' => 'topup', 'credits' => 2500, 'coupon' => 'eid2026'])->assertOk()
        ->assertJsonPath('data.list_minor', 100000)
        ->assertJsonPath('data.discount_minor', 10000)
        ->assertJsonPath('data.total_minor', 90000)
        ->assertJsonPath('data.coupon_status', 'applied')
        ->assertJsonPath('data.vat_minor', 90000 - (int) round(90000 * 10000 / 11500));
});

it('records a manual bKash payment pending verification, lists it and hides other workspaces', function (): void {
    $foreign = billing_foreign_payment();
    $this->apiAsMember(MemberRole::Owner);

    $id = $this->postJson('/api/v1/billing/checkout', ['purpose' => 'plan', 'plan_key' => 'growth', 'method' => 'manual', 'trx_id' => 'BKX1', 'payer_number' => '01711000789'])
        ->assertCreated()
        ->assertJsonPath('data.status', 'pending_verification')
        ->assertJsonPath('data.amount_minor', 249900)
        ->json('data.id');

    $this->getJson('/api/v1/billing/payments')->assertOk()->assertJsonCount(1, 'data');
    $this->getJson("/api/v1/billing/payments/{$id}")->assertOk()->assertJsonPath('data.payer_label', 'bKash · 01711-***789');
    $this->getJson("/api/v1/billing/payments/{$foreign->id}")->assertNotFound();
});

it('lists invoices and the credit ledger with cursor pagination and isolates tenants', function (): void {
    $other = Workspace::factory()->create();
    $foreign = CurrentWorkspace::runAs($other, fn () => Invoice::query()->create([
        'number' => 'INV-2026-12-9999', 'status' => 'paid', 'description' => 'x', 'subtotal_minor' => 1, 'vat_minor' => 0, 'total_minor' => 1, 'issued_at' => now(),
    ]));
    [, $ws] = $this->apiAsMember(MemberRole::Owner);

    $this->getJson('/api/v1/billing/invoices')->assertOk()->assertJsonCount(0, 'data')->assertJsonStructure(['meta' => ['next_cursor', 'per_page']]);
    $this->getJson("/api/v1/billing/invoices/{$foreign->id}")->assertNotFound();
    $this->getJson('/api/v1/billing/ledger')->assertOk();
});

it('updates the invoice tax details', function (): void {
    [, $ws] = $this->apiAsMember(MemberRole::Owner);
    $this->patchJson('/api/v1/billing/details', ['bin' => 'abc'])->assertStatus(422);
    $this->patchJson('/api/v1/billing/details', ['bin' => '004567891-0101', 'name' => 'ঢাকা ফ্যাশন হাউস'])
        ->assertOk()->assertJsonPath('data.bin', '004567891-0101');
});
