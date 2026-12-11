<?php

declare(strict_types=1);

namespace App\Actions\Inbox;

use App\Enums\DeliveryStatus;
use App\Enums\MessageDirection;
use App\Enums\SenderType;
use App\Events\Inbox\MessageUpdated;
use App\Exceptions\DomainException;
use App\Models\Message;

/**
 * Re-queues a failed (or ambiguous "unknown") outbound agent/AI message. The window is checked again unless it
 * is a WhatsApp template.
 */
final class RetryMessage
{
    public function handle(Message $message): Message
    {
        if ($message->direction !== MessageDirection::Outbound || ! in_array($message->sender_type, [SenderType::Agent, SenderType::Ai], true)) {
            throw DomainException::make('INVALID_MESSAGE', __('inbox.errors.retry_not_allowed'), 422);
        }
        if (! in_array($message->delivery_status, [DeliveryStatus::Failed, DeliveryStatus::Unknown], true)) {
            throw DomainException::make('INVALID_STATUS_TRANSITION', __('inbox.errors.retry_not_failed'), 409);
        }
        if (($message->content['type'] ?? null) !== 'template') {
            MessagingWindow::assertAgentCanSend($message->conversation);
        }

        $message->forceFill(['delivery_status' => DeliveryStatus::Queued, 'error_code' => null, 'error_message' => null])->save();
        Realtime::dispatch(new MessageUpdated($message));
        SendMessage::dispatchOutbound($message);

        return $message->load('sender');
    }
}
