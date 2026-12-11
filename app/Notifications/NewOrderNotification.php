<?php

declare(strict_types=1);

namespace App\Notifications;

use App\Models\Order;

/**
 * A new order was created (AI draft, inbox or manual). Send from COMMERCE after CreateOrder:
 *
 *     (new NewOrderNotification($order))->notifyMembers($workspace, exceptUserIds: [$actor?->id]);
 */
final class NewOrderNotification extends WorkspaceNotification
{
    public function __construct(public readonly Order $order) {}

    public function kind(): string
    {
        return 'order';
    }

    public function workspaceId(): string
    {
        return (string) $this->order->workspace_id;
    }

    public function titleKey(): string
    {
        return 'workspace.notifications.messages.order.title';
    }

    public function bodyKey(): string
    {
        return 'workspace.notifications.messages.order.body';
    }

    public function params(): array
    {
        return [
            'number' => (string) $this->order->number,
            'name' => (string) $this->order->customer_name,
            // Rendered as :total (Money::format in the reader's locale) by NotificationResource.
            'total_minor' => (int) $this->order->total_minor,
        ];
    }

    public function url(): string
    {
        return '/orders/'.$this->order->getKey();
    }

    public function meta(): array
    {
        return ['order_id' => $this->order->getKey(), 'total_minor' => (int) $this->order->total_minor, 'source' => $this->order->source->value];
    }
}
