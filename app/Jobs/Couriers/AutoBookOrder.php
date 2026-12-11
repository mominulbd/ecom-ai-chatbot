<?php

declare(strict_types=1);

namespace App\Jobs\Couriers;

use App\Actions\Couriers\BookConsignment;
use App\Actions\Couriers\CheckCustomerRisk;
use App\Enums\OrderStatus;
use App\Exceptions\DomainException;
use App\Jobs\Concerns\InteractsWithWorkspace;
use App\Models\CourierConsignment;
use App\Models\CourierSetting;
use App\Models\Order;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

/**
 * "কনফার্ম হলেই অটো বুক করুন": books a just-confirmed order through smart routing. Orders confirmed
 * by phone call are left for team review (Figma: "কলে কনফার্ম হলে টিম রিভিউ করে"). Risky customers
 * (team call / advance / hold) are not auto-booked; BookConsignment notes why on the order timeline.
 */
final class AutoBookOrder implements ShouldBeUnique, ShouldQueue
{
    use InteractsWithWorkspace, Queueable;

    public int $tries = 3;

    /** @var list<int> */
    public array $backoff = [60, 600];

    public function __construct(string $workspaceId, public string $orderId)
    {
        $this->workspaceId = $workspaceId;
    }

    public function uniqueId(): string
    {
        return $this->orderId;
    }

    public function handle(BookConsignment $book, CheckCustomerRisk $risk): void
    {
        $settings = CourierSetting::current();
        /** @var Order|null $order */
        $order = Order::query()->find($this->orderId);
        if (! $settings->auto_book_on_confirm || ! $order || $order->status !== OrderStatus::Confirmed) {
            return;
        }
        if (($order->confirmation_method ?? null) === 'call') {
            return;
        }
        if (CourierConsignment::query()->where('order_id', $order->id)->whereNotIn('status', ['failed', 'cancelled'])->exists()) {
            return;
        }
        if ($settings->risk_check_enabled && $order->customer_phone) {
            rescue(fn () => $risk->handle($order->customer_phone), report: false);
        }
        try {
            $book->handle($order, null, null, [], 'auto');
        } catch (DomainException $e) {
            // Not bookable (no courier connected, already booked, API down after fallback): leave it to the team.
            report_if($e->errorCode === 'COURIER_BOOKING_FAILED', $e);
        }
    }
}
