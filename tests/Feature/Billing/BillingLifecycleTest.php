<?php

declare(strict_types=1);

use App\Actions\Billing\ActivatePlan;
use App\Actions\Billing\RunLifecycle;
use App\Enums\Billing\BillingCycle;
use App\Enums\Billing\SubscriptionStatus;
use App\Enums\MemberRole;
use App\Models\CreditLedgerEntry;
use App\Models\Workspace;
use App\Notifications\Billing\PassStatusChanged;
use App\Notifications\Billing\RenewalReminder;
use App\Services\Billing\Entitlements;
use Illuminate\Support\Facades\Notification;

require_once __DIR__.'/BillingHelpers.php';

beforeEach(function (): void {
    billing_plans();
    Notification::fake();
});

it('starts a 14-day Growth trial with 500 AI replies when a workspace is created', function (): void {
    $ws = Workspace::factory()->create();
    $sub = billing_sub($ws);

    expect($sub->status)->toBe(SubscriptionStatus::Trialing)
        ->and($sub->plan_key)->toBe('growth')
        ->and($sub->ai_replies_quota)->toBe(500)
        ->and((int) round($sub->created_at->diffInDays($sub->trial_ends_at)))->toBe(14)
        ->and($ws->fresh()->plan)->toBe('growth');
});

it('drops an expired trial to Free and notifies the owner', function (): void {
    [$owner, $ws] = $this->member(MemberRole::Owner);

    $this->travel(15)->days();
    app(RunLifecycle::class)->handle($ws);

    $sub = billing_sub($ws);
    expect($sub->status)->toBe(SubscriptionStatus::Free)
        ->and($sub->plan_key)->toBe('free')
        ->and($sub->ai_replies_quota)->toBe(100);
    Notification::assertSentTo($owner, PassStatusChanged::class, fn ($n) => $n->status === 'free');
});

it('moves an ended pass to grace (AI paused, inbox works) and then to Free', function (): void {
    [$owner, $ws] = $this->member(MemberRole::Owner);
    app(ActivatePlan::class)->handle(billing_sub($ws), billing_plan('starter'), BillingCycle::Monthly);

    $this->travel(31)->days();
    app(RunLifecycle::class)->handle($ws);
    $sub = billing_sub($ws);
    expect($sub->status)->toBe(SubscriptionStatus::Grace)
        ->and($sub->aiActive())->toBeFalse()
        ->and(app(Entitlements::class)->can($ws, 'ai_reply'))->toBeFalse();
    Notification::assertSentTo($owner, PassStatusChanged::class, fn ($n) => $n->status === 'grace');

    $this->travel(5)->days();
    app(RunLifecycle::class)->handle($ws);
    expect(billing_sub($ws)->status)->toBe(SubscriptionStatus::Free);
});

it('sends T-3, T-1 and T-0 reminders exactly once each', function (): void {
    [$owner, $ws] = $this->member(MemberRole::Owner);
    $this->travelTo(now('Asia/Dhaka')->setTime(10, 0)->utc());
    app(ActivatePlan::class)->handle(billing_sub($ws), billing_plan('growth'), BillingCycle::Monthly);

    foreach ([27 * 24, 48, 22] as $hours) { // → T-3, T-1, T-0 (morning of the last day, before expiry)
        $this->travel($hours)->hours();
        app(RunLifecycle::class)->handle($ws);
        app(RunLifecycle::class)->handle($ws); // idempotent
    }

    Notification::assertSentToTimes($owner, RenewalReminder::class, 3);
    Notification::assertSentTo($owner, RenewalReminder::class, fn ($n) => $n->daysLeft === 0);
});

it('renews the same plan by extending the paid-through date and rolls annual cycles every 30 days', function (): void {
    [, $ws] = $this->member();
    $sub = app(ActivatePlan::class)->handle(billing_sub($ws), billing_plan('growth'), BillingCycle::Annual);
    expect((int) round($sub->current_period_start->diffInDays($sub->ends_at)))->toBe(360);

    billing_use($ws, 4000);
    $this->travel(31)->days();
    app(RunLifecycle::class)->handle($ws);

    $sub = billing_sub($ws);
    expect($sub->status)->toBe(SubscriptionStatus::Active)
        ->and(app(Entitlements::class)->aiRepliesUsed($ws))->toBe(0)
        ->and($sub->ai_replies_quota)->toBe(5000);
});

it('writes AI-reply overflow beyond the plan quota to the credit ledger in the daily batch', function (): void {
    [, $ws] = $this->member();
    $sub = billing_sub($ws);
    $sub->forceFill(['credit_balance' => 1000])->save();
    billing_use($ws, 620); // quota 500 → 120 overflow

    $e = app(Entitlements::class);
    expect($e->remaining($ws, 'ai_replies'))->toBe(880);

    app(RunLifecycle::class)->handle($ws, settle: true);
    app(RunLifecycle::class)->handle($ws, settle: true); // no double debit

    $sub = billing_sub($ws);
    expect($sub->credit_balance)->toBe(880)
        ->and(CreditLedgerEntry::query()->forWorkspace($ws)->where('type', 'usage')->sum('delta'))->toEqual(-120)
        ->and(app(Entitlements::class)->remaining($ws, 'ai_replies'))->toBe(880);
});

it('runs the lifecycle command for every workspace', function (): void {
    Workspace::factory()->count(2)->create();
    $this->artisan('billing:lifecycle')->assertSuccessful();
});
