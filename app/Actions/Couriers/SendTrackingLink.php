<?php

declare(strict_types=1);

namespace App\Actions\Couriers;

use App\Enums\DeliveryStatus;
use App\Enums\MessageDirection;
use App\Enums\SenderType;
use App\Models\Conversation;
use App\Models\CourierConsignment;
use App\Models\Message;

/**
 * "কাস্টমারকে ট্র্যাকিং লিংক পাঠান": after booking, posts the consignment number + tracking link into
 * the order's conversation (Messenger/WhatsApp) through the CHANNELS outbound pipeline. Best effort:
 * skipped when there is no conversation, the 24 h window is closed or the outbound job is missing.
 */
final class SendTrackingLink
{
    public function handle(CourierConsignment $consignment): ?Message
    {
        $order = $consignment->order;
        if (! $order?->conversation_id || ! class_exists('App\\Jobs\\Channels\\SendOutboundMessage')) {
            return null;
        }
        /** @var Conversation|null $c */
        $c = Conversation::query()->find($order->conversation_id);
        if (! $c || ! $c->windowOpen()) {
            return null;
        }

        $text = __('couriers.tracking_message', [
            'number' => $order->number,
            'courier' => $consignment->courier->label(),
            'code' => $consignment->tracking_code ?? $consignment->consignment_id,
            'url' => $consignment->tracking_url ?? '',
        ]);

        return rescue(function () use ($c, $text) {
            $m = Message::query()->create([
                'conversation_id' => $c->id,
                'channel_id' => $c->channel_id,
                'direction' => MessageDirection::Outbound,
                'sender_type' => SenderType::System,
                'origin' => 'app',
                'content' => ['type' => 'text', 'text' => trim($text)],
                'text' => trim($text),
                'delivery_status' => DeliveryStatus::Queued,
                'sent_at' => now(),
            ]);
            $job = 'App\\Jobs\\Channels\\SendOutboundMessage';
            dispatch(new $job($m->id));

            return $m;
        }, null, report: false);
    }
}
