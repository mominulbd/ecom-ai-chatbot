<?php

declare(strict_types=1);

namespace App\Actions\Channels;

use App\Actions\Inbox\Realtime;
use App\Enums\DeliveryStatus;
use App\Enums\MessageDirection;
use App\Events\Inbox\MessageUpdated;
use App\Models\Channel;
use App\Models\ContactIdentity;
use App\Models\Message;
use App\Services\Channels\Data\InboundStatusData;

/**
 * Applies sent / delivered / read / failed updates to outbound messages, monotonically (late or duplicate
 * webhooks never regress a status). Messenger read/delivery receipts may carry only a watermark: every
 * outbound message of that customer sent before it is updated. Fires `message.updated` per changed row.
 */
final class RecordDeliveryStatus
{
    private const array RANK = ['pending' => 0, 'queued' => 1, 'unknown' => 2, 'sent' => 3, 'delivered' => 4, 'read' => 5, 'failed' => -1];

    /** Max rows touched by one watermark receipt. */
    private const int WATERMARK_LIMIT = 50;

    public static function next(DeliveryStatus $current, string $incoming): ?DeliveryStatus
    {
        $c = $current->value;
        if ($incoming === 'failed') {
            return in_array($c, ['delivered', 'read', 'failed'], true) ? null : DeliveryStatus::Failed;
        }
        if ($c === 'failed') {
            return $incoming === 'sent' ? null : DeliveryStatus::from($incoming);
        }

        return (self::RANK[$incoming] ?? -1) > self::RANK[$c] ? DeliveryStatus::from($incoming) : null;
    }

    /**
     * @return int number of messages changed
     */
    public function handle(Channel $channel, InboundStatusData $d): int
    {
        $query = Message::query()->where('channel_id', $channel->id)->where('direction', MessageDirection::Outbound->value);

        if ($d->externalMessageIds !== []) {
            $messages = (clone $query)->whereIn('external_id', $d->externalMessageIds)->get();
        } elseif ($d->watermark !== null) {
            $identity = ContactIdentity::query()->where('channel_id', $channel->id)->where('external_user_id', $d->externalUserId)->first();
            if ($identity === null) {
                return 0;
            }
            $states = $d->status === 'read' ? ['sent', 'delivered', 'unknown'] : ['sent', 'unknown'];
            $messages = (clone $query)
                ->whereIn('conversation_id', $identity->conversations()->select('id'))
                ->whereNotNull('external_id')
                ->whereIn('delivery_status', $states)
                ->where('sent_at', '<=', $d->watermark)
                ->latest('sent_at')
                ->limit(self::WATERMARK_LIMIT)
                ->get();
        } else {
            return 0;
        }

        $changed = 0;
        foreach ($messages as $m) {
            $next = self::next($m->delivery_status, $d->status);
            if ($next === null) {
                continue;
            }
            $patch = ['delivery_status' => $next];
            if ($next === DeliveryStatus::Delivered) {
                $patch['delivered_at'] = $m->delivered_at ?? $d->occurredAt;
            }
            if ($next === DeliveryStatus::Read) {
                $patch['read_at'] = $m->read_at ?? $d->occurredAt;
                $patch['delivered_at'] = $m->delivered_at ?? $d->occurredAt;
            }
            if ($next === DeliveryStatus::Failed) {
                $patch['error_code'] = 'whatsapp:'.($d->error['code'] ?? 'unknown');
                $patch['error_message'] = $d->error['title'] ?? null;
            } elseif ($m->delivery_status === DeliveryStatus::Failed || $m->delivery_status === DeliveryStatus::Unknown) {
                $patch['error_code'] = null;
                $patch['error_message'] = null;
            }
            $m->forceFill($patch)->save();
            Realtime::dispatch(new MessageUpdated($m));
            $changed++;
        }

        return $changed;
    }
}
