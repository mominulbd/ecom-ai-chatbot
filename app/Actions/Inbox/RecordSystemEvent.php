<?php

declare(strict_types=1);

namespace App\Actions\Inbox;

use App\Enums\DeliveryStatus;
use App\Enums\MessageDirection;
use App\Enums\SenderType;
use App\Events\Inbox\MessageCreated;
use App\Models\Conversation;
use App\Models\Message;
use App\Models\User;

/**
 * Inserts an internal system line into a thread ("Farhana took over", "AI handed off"). Never sent to the
 * customer and never changes the list preview. Events: takeover, giveback, assigned, unassigned,
 * status_changed, handoff, ai_paused_echo.
 */
final class RecordSystemEvent
{
    /**
     * @param  array<string, string>  $params
     */
    public function handle(Conversation $c, string $event, array $params = [], ?User $actor = null): Message
    {
        $m = Message::query()->create([
            'conversation_id' => $c->id,
            'channel_id' => $c->channel_id,
            'direction' => MessageDirection::Outbound,
            'sender_type' => SenderType::System,
            'sender_user_id' => $actor?->id,
            'origin' => 'system',
            'content' => ['type' => 'event', 'event' => $event, 'params' => (object) $params],
            'text' => null,
            'delivery_status' => DeliveryStatus::Sent,
            'sent_at' => now(),
        ]);

        Realtime::dispatch(new MessageCreated($m));

        return $m;
    }
}
