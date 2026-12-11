<?php

declare(strict_types=1);

namespace App\Actions\Commerce;

use App\Enums\ActorType;
use App\Enums\OrderStatus;
use App\Models\Contact;
use App\Models\Order;

/**
 * The customer tapped "হ্যাঁ, কনফার্ম করছি" on the order-confirmation button (CHANNELS postback).
 * Confirms the order (reserving stock) when it belongs to that contact and is still a draft; otherwise a no-op.
 */
final class ConfirmOrderFromPostback
{
    public function __construct(private ChangeOrderStatus $change) {}

    public function handle(string $orderId, Contact $contact): ?Order
    {
        $order = Order::query()->find($orderId);
        if ($order === null || $order->status !== OrderStatus::Draft) {
            return $order;
        }
        if ($order->contact_id !== null && $order->contact_id !== $contact->id) {
            return null;
        }

        return $this->change->handle($order, null, OrderStatus::Confirmed, null, 'button', ActorType::System);
    }
}
