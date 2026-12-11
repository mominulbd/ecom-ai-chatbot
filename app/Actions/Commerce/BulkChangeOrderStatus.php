<?php

declare(strict_types=1);

namespace App\Actions\Commerce;

use App\Enums\OrderStatus;
use App\Exceptions\DomainException;
use App\Models\Order;
use App\Models\User;

/** Bulk action bar on the orders list: applies a status to many orders, collecting per-order failures. */
final class BulkChangeOrderStatus
{
    public function __construct(private ChangeOrderStatus $change) {}

    /**
     * @param  list<string>  $orderIds
     * @return array{updated: int, failed: list<array{id: string, number: int, code: string, message: string}>}
     */
    public function handle(array $orderIds, ?User $actor, OrderStatus $to, ?string $note = null): array
    {
        $updated = 0;
        $failed = [];
        foreach (Order::query()->whereIn('id', $orderIds)->orderBy('number')->get() as $order) {
            try {
                $this->change->handle($order, $actor, $to, $note);
                $updated++;
            } catch (DomainException $e) {
                $failed[] = ['id' => $order->id, 'number' => $order->number, 'code' => $e->errorCode, 'message' => $e->getMessage()];
            }
        }

        return ['updated' => $updated, 'failed' => $failed];
    }
}
