<?php

declare(strict_types=1);

use App\Enums\Billing\BillingPaymentStatus;
use App\Enums\Billing\SubscriptionStatus;
use App\Enums\MemberRole;
use App\Models\AuditLog;
use App\Models\Payment;
use App\Models\User;
use App\Models\Workspace;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\Notification;

require_once __DIR__.'/BillingHelpers.php';

beforeEach(function (): void {
    billing_plans();
    Notification::fake();
});

function billing_admin(): User
{
    return User::factory()->create(['is_platform_admin' => true]);
}

it('lets a platform admin view, change plan, extend and comp a subscription — audited', function (): void {
    $ws = Workspace::factory()->create();
    $this->actingAs(billing_admin());

    $this->getJson("/admin/billing/workspaces/{$ws->id}")->assertOk()->assertJsonPath('data.summary.subscription.status', 'trialing');

    $this->postJson("/admin/billing/workspaces/{$ws->id}", ['action' => 'change_plan', 'plan_key' => 'starter'])->assertStatus(422); // reason required
    $this->postJson("/admin/billing/workspaces/{$ws->id}", ['action' => 'change_plan', 'plan_key' => 'starter', 'reason' => 'Pilot merchant'])
        ->assertOk()->assertJsonPath('data.summary.subscription.plan_key', 'starter');

    $ends = billing_sub($ws)->ends_at;
    $this->postJson("/admin/billing/workspaces/{$ws->id}", ['action' => 'extend', 'days' => 7, 'reason' => 'Outage compensation'])->assertOk();
    expect(billing_sub($ws)->ends_at->diffInDays($ends, true))->toEqual(7.0);

    $this->postJson("/admin/billing/workspaces/{$ws->id}", ['action' => 'credits', 'credits' => 100, 'reason' => 'Ticket #4821'])->assertOk()
        ->assertJsonPath('data.summary.subscription.credit_balance', 100);

    expect(AuditLog::query()->where('workspace_id', $ws->id)->where('action', 'like', 'admin.billing.%')->count())->toBe(3);
});

it('lets an admin mark a manual payment paid, which activates the plan', function (): void {
    $ws = Workspace::factory()->create();
    $payment = CurrentWorkspace::runAs($ws, fn () => Payment::query()->create([
        'purpose' => 'plan', 'gateway' => 'manual', 'method' => 'manual', 'status' => 'pending_verification', 'amount_minor' => 249900,
        'plan_key' => 'growth', 'billing_cycle' => 'monthly', 'tran_id' => 'EACMANUAL1', 'gateway_trx_id' => 'BKX1',
    ]));
    $this->actingAs(billing_admin());

    $this->postJson("/admin/billing/payments/{$payment->id}/mark-paid", ['note' => 'Checked in bKash app'])->assertOk()->assertJsonPath('data.status', 'paid');
    $this->postJson("/admin/billing/payments/{$payment->id}/mark-paid", ['note' => 'again'])->assertStatus(409);

    expect($payment->refresh()->status)->toBe(BillingPaymentStatus::Paid)
        ->and(billing_sub($ws)->status)->toBe(SubscriptionStatus::Active)
        ->and(AuditLog::query()->where('action', 'admin.billing.payment_marked_paid')->exists())->toBeTrue();
});

it('forbids non-admins from the admin billing endpoints', function (): void {
    [$owner, $ws] = $this->actingAsMember(MemberRole::Owner);
    $this->getJson("/admin/billing/workspaces/{$ws->id}")->assertForbidden();
    $this->postJson("/admin/billing/workspaces/{$ws->id}", ['action' => 'extend', 'days' => 30, 'reason' => 'free month'])->assertForbidden();
});

it('lets an admin edit a plan with a reason', function (): void {
    $this->actingAs(billing_admin());
    $plan = billing_plan('starter');
    $this->patch("/admin/billing/plans/{$plan->id}", ['ai_replies' => 2000, 'reason' => 'Pilot feedback'])->assertRedirect();
    expect($plan->refresh()->ai_replies)->toBe(2000);
});
