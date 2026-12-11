<?php

declare(strict_types=1);

require_once __DIR__.'/helpers.php';

use App\Enums\Billing\BillingPaymentStatus;
use App\Enums\Billing\PaymentGateway;
use App\Enums\Billing\PaymentPurpose;
use App\Enums\MemberRole;
use App\Events\Billing\OrderAdvancePaid;
use App\Events\Commerce\OrderUpdated;
use App\Models\Order;
use App\Models\OrderEvent;
use App\Models\Payment;
use App\Models\PaymentSetting;
use App\Models\Workspace;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Str;

function advancePayment(Workspace $ws, Order $order, int $amount, BillingPaymentStatus $status = BillingPaymentStatus::Paid): Payment
{
    return CurrentWorkspace::runAs($ws, fn () => Payment::query()->forceCreate([
        'workspace_id' => $ws->id, 'purpose' => PaymentPurpose::OrderAdvance, 'gateway' => PaymentGateway::Bkash,
        'status' => $status, 'amount_minor' => $amount, 'order_id' => $order->id, 'tran_id' => 'T'.Str::random(12),
        'paid_at' => $status === BillingPaymentStatus::Paid ? now() : null,
    ]));
}

it('records an advance payment on the order, writes the timeline once and broadcasts', function (): void {
    Event::fake([OrderUpdated::class]);
    [, $ws] = $this->member();
    $order = CurrentWorkspace::runAs($ws, fn () => Order::factory()->create(['delivery_charge_minor' => 12000, 'total_minor' => 332000]));

    $payment = advancePayment($ws, $order, 12000);
    event(new OrderAdvancePaid($payment));
    event(new OrderAdvancePaid($payment)); // re-delivery is idempotent

    $order->refresh();
    expect($order->advance_paid_minor)->toBe(12000)
        ->and($order->payment_status->value)->toBe('unpaid')
        ->and(CurrentWorkspace::runAs($ws, fn () => OrderEvent::query()->where('order_id', $order->id)->where('note', 'like', 'advance_paid:%')->count()))->toBe(1);
    Event::assertDispatched(OrderUpdated::class, fn ($e) => $e->order->id === $order->id);

    [$user] = $this->member(MemberRole::Owner, $ws);
    $this->actingAs($user)->get("/orders/{$order->id}")->assertOk()
        ->assertInertia(fn ($page) => $page->where('order.data.advance_paid_minor', 12000)->where('order.data.cod_amount_minor', 320000));
});

it('marks the order paid when the advance covers the total and ignores unpaid payments', function (): void {
    [, $ws] = $this->member();
    $order = CurrentWorkspace::runAs($ws, fn () => Order::factory()->create(['delivery_charge_minor' => 6000, 'total_minor' => 50000]));

    event(new OrderAdvancePaid(advancePayment($ws, $order, 50000, BillingPaymentStatus::Pending)));
    expect($order->refresh()->advance_paid_minor)->toBe(0);

    event(new OrderAdvancePaid(advancePayment($ws, $order, 50000)));
    expect($order->refresh()->payment_status->value)->toBe('paid')->and($order->advance_paid_minor)->toBe(50000);
});

it('creates a payment link from the order page route and 404s other workspaces', function (): void {
    [, $ws] = $this->actingAsMember(MemberRole::Agent);
    $order = CurrentWorkspace::runAs($ws, function () {
        PaymentSetting::current()->forceFill(['methods' => ['bkash' => ['enabled' => true, 'number' => '01712345678']]])->save();

        return Order::factory()->create(['delivery_charge_minor' => 12000, 'total_minor' => 332000]);
    });
    $other = Workspace::factory()->create();
    $foreign = CurrentWorkspace::runAs($other, fn () => Order::factory()->create());

    $res = $this->postJson("/orders/{$order->id}/payment-link")->assertCreated()->assertJsonPath('data.amount_minor', 12000);
    expect($res->json('url'))->toContain('/pay/');
    $this->postJson("/orders/{$foreign->id}/payment-link")->assertNotFound();
});
