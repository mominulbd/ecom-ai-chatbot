<?php

declare(strict_types=1);

use App\Actions\Commerce\CreateProduct;
use App\Enums\MemberRole;
use App\Exceptions\DomainException;
use App\Models\Channel;
use App\Models\Plan;
use App\Notifications\Billing\UsageAlert;
use App\Services\Billing\Entitlements;
use App\Services\Billing\UsageProp;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Notification;

require_once __DIR__.'/BillingHelpers.php';

beforeEach(function (): void {
    billing_plans();
    Notification::fake();
});

it('blocks AI replies at zero quota, alerts loudly once, and resumes with top-up credits', function (): void {
    [$owner, $ws] = $this->member(MemberRole::Owner);
    $e = app(Entitlements::class);

    billing_use($ws, 400);
    expect($e->allowAiReply($ws))->toBeTrue();
    Notification::assertSentTo($owner, UsageAlert::class, fn ($n) => $n->threshold === 80);

    billing_use($ws, 500);
    expect($e->allowAiReply($ws))->toBeFalse()
        ->and($e->remaining($ws, 'ai_replies'))->toBe(0)
        ->and(Gate::forUser($owner)->allows('billing.ai-reply', [$ws]))->toBeFalse();
    $e->allowAiReply($ws);
    Notification::assertSentToTimes($owner, UsageAlert::class, 2);
    Notification::assertSentTo($owner, UsageAlert::class, fn ($n) => $n->threshold === 100);

    billing_sub($ws)->forceFill(['credit_balance' => 50])->save();
    $e->flush();
    expect($e->allowAiReply($ws))->toBeTrue()->and($e->remaining($ws, 'ai_replies'))->toBe(50);
});

it('meters non-gateway usage with consume()', function (): void {
    [, $ws] = $this->member();
    $e = app(Entitlements::class);
    $e->consume($ws, 'ai_replies', 3);
    expect($e->aiRepliesUsed($ws))->toBe(3)->and($e->remaining($ws, 'ai_replies'))->toBe(497);
});

it('enforces seat, channel and product limits through gates', function (): void {
    [$owner, $ws] = $this->member(MemberRole::Owner);
    billing_sub($ws)->forceFill(['plan_key' => 'free'])->save();
    app(Entitlements::class)->flush();
    $this->actingAs($owner);
    CurrentWorkspace::set($ws);

    expect(Gate::allows('billing.add-seat'))->toBeFalse() // Free: 1 seat, owner uses it
        ->and(Gate::allows('billing.connect-channel', 'messenger'))->toBeTrue()
        ->and(Gate::allows('billing.connect-channel', 'whatsapp'))->toBeFalse()
        ->and(Gate::allows('billing.create-product'))->toBeTrue()
        ->and(Gate::allows('billing.feature', 'risk_score'))->toBeFalse();

    Channel::factory()->for($ws)->create(['type' => 'messenger']);
    app(Entitlements::class)->flush();
    expect(Gate::allows('billing.connect-channel', 'messenger'))->toBeFalse();

    // Add-ons raise limits.
    billing_sub($ws)->forceFill(['addons' => ['seats' => 1, 'fb_ig' => 1]])->save();
    app(Entitlements::class)->flush();
    expect(Gate::allows('billing.add-seat'))->toBeTrue()
        ->and(Gate::allows('billing.connect-channel', 'messenger'))->toBeTrue();
});

it('treats unlimited limits (Pro products) as null', function (): void {
    [, $ws] = $this->member();
    billing_sub($ws)->forceFill(['plan_key' => 'pro'])->save();
    app(Entitlements::class)->flush();
    expect(app(Entitlements::class)->limit($ws, 'products'))->toBeNull()
        ->and(app(Entitlements::class)->remaining($ws, 'products'))->toBeNull();
});

it('shares the usage prop with the shell', function (): void {
    [, $ws] = $this->actingAsMember(MemberRole::Agent);
    billing_use($ws, 312);
    Cache::flush();

    $this->get('/billing/plans')->assertForbidden();
    $this->withHeaders(['X-Inertia' => 'true'])->get('/settings/payment-methods'); // any page shares props
    $prop = UsageProp::forWorkspace($ws);
    expect($prop)->toMatchArray(['used' => 312, 'limit' => 500, 'plan' => 'growth', 'status' => 'trialing']);
});

it('blocks inviting beyond the plan seat limit (Free: 1 seat)', function (): void {
    Mail::fake();
    [, $ws] = $this->apiAsMember(MemberRole::Owner);
    billing_sub($ws)->forceFill(['plan_key' => 'free'])->save();
    app(Entitlements::class)->flush();

    $this->postJson('/api/v1/team/invitations', ['emails' => ['new@shop.test'], 'role' => 'agent'])
        ->assertForbidden()->assertJson(['code' => 'PLAN_LIMIT_REACHED']);

    billing_sub($ws)->forceFill(['plan_key' => 'growth'])->save();
    app(Entitlements::class)->flush();
    $this->postJson('/api/v1/team/invitations', ['emails' => ['new@shop.test'], 'role' => 'agent'])->assertSuccessful();
});

it('blocks product creation beyond the plan limit', function (): void {
    [$owner, $ws] = $this->member(MemberRole::Owner);
    billing_sub($ws)->forceFill(['plan_key' => 'free'])->save();
    Plan::query()->where('key', 'free')->update(['limits' => ['products' => 0, 'seats' => 1]]);
    app(Entitlements::class)->flush();

    expect(fn () => CurrentWorkspace::runAs($ws, fn () => app(CreateProduct::class)->handle($ws, $owner, ['name' => 'Saree'])))
        ->toThrow(DomainException::class);
});
