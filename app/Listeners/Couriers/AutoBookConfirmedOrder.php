<?php

declare(strict_types=1);

namespace App\Listeners\Couriers;

use App\Enums\OrderStatus;
use App\Jobs\Couriers\AutoBookOrder;
use App\Models\CourierSetting;
use App\Support\Tenancy\CurrentWorkspace;

/**
 * Listens to App\Events\Commerce\OrderUpdated / OrderCreated: an order that just became confirmed with
 * auto-book on → AutoBookOrder (queued).
 */
final class AutoBookConfirmedOrder
{
    public function handle(object $event): void
    {
        $order = $event->order ?? null;
        if (! $order || $order->status !== OrderStatus::Confirmed || ! ($order->wasChanged('status') || $order->wasRecentlyCreated)) {
            return;
        }
        $enabled = CurrentWorkspace::runAs($order->workspace_id, fn () => CourierSetting::current()->auto_book_on_confirm);
        if ($enabled) {
            AutoBookOrder::dispatch($order->workspace_id, $order->id)->afterCommit();
        }
    }
}
