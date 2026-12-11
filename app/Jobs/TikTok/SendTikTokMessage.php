<?php

declare(strict_types=1);

namespace App\Jobs\TikTok;

use App\Enums\ChannelType;
use App\Enums\DeliveryStatus;
use App\Enums\MessageDirection;
use App\Exceptions\DomainException;
use App\Jobs\Concerns\InteractsWithWorkspace;
use App\Models\Message;
use App\Services\Meta\Exceptions\ChannelNeedsReauth;
use App\Services\Meta\Exceptions\MetaApiException;
use App\Services\TikTok\InboxEvents;
use App\Services\TikTok\TikTokAdapter;
use App\Services\TikTok\TikTokApproval;
use App\Services\TikTok\TikTokDmWindow;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

/**
 * Sends a queued outbound message (direction out, status queued) on a TikTok conversation through the Business
 * Messaging API. Implements the same contract as App\Jobs\Channels\SendOutboundMessage for `tiktok` channels:
 * sets delivery_status / external_id, fires MessageUpdated, marks the channel needs_reauth on auth errors.
 *
 * Guards (in order): DMs enabled for the workspace (flag `tiktok_dm` + TikTok approval) → 48 h window / 10 / 3
 * message limits (TikTokDmWindow) → a known TikTok conversation_id (no business-initiated conversations).
 * A blocked send is marked failed with error_code WINDOW_CLOSED / TIKTOK_DM_LIMIT_REACHED / TIKTOK_DM_DISABLED.
 */
class SendTikTokMessage implements ShouldQueue
{
    use InteractsWithWorkspace, Queueable;

    public int $tries = 4;

    /** @var list<int> */
    public array $backoff = [10, 60, 300];

    public function __construct(string $workspaceId, public string $messageId)
    {
        $this->workspaceId = $workspaceId;
        $this->onQueue('outbound');
    }

    public function handle(TikTokAdapter $adapter): void
    {
        $message = Message::query()->with(['conversation.contactIdentity', 'channel'])->find($this->messageId);
        if ($message === null || $message->direction !== MessageDirection::Outbound
            || ! in_array($message->delivery_status, [DeliveryStatus::Queued, DeliveryStatus::Pending], true)) {
            return;
        }
        $conversation = $message->conversation;
        $channel = $message->channel;
        if ($conversation === null || $channel === null || $channel->type !== ChannelType::Tiktok) {
            return;
        }

        if (! TikTokApproval::dmEnabled($channel->workspace_id)) {
            $this->markFailed($message, 'TIKTOK_DM_DISABLED', __('tiktok.errors.dm_disabled'));

            return;
        }

        try {
            TikTokDmWindow::for($conversation, excludeMessageId: (string) $message->id)->assertCanSend();
        } catch (DomainException $e) {
            $this->markFailed($message, $e->errorCode, $e->getMessage());

            return;
        }

        $threadId = (string) (($conversation->contactIdentity->profile ?? [])['tiktok_conversation_id'] ?? '');
        if ($threadId === '') {
            $this->markFailed($message, 'WINDOW_CLOSED', __('tiktok.errors.dm_no_initiation'));

            return;
        }

        $text = TikTokAdapter::textOf((array) $message->content) ?: (string) $message->text;

        try {
            $result = $adapter->sendTextFor($channel, $threadId, $text);
        } catch (MetaApiException $e) {
            $message->forceFill(['send_attempts' => $message->send_attempts + 1])->save();
            if (! $e instanceof ChannelNeedsReauth && $e->retryable() && $this->attempts() < $this->tries) {
                $this->release($e->retryAfterSeconds ?? $this->backoff[min($this->attempts() - 1, count($this->backoff) - 1)]);

                return;
            }
            $this->markFailed($message, $e instanceof ChannelNeedsReauth ? 'CHANNEL_NEEDS_REAUTH' : 'TIKTOK_SEND_FAILED', $e->getMessage());

            return;
        }

        $message->forceFill([
            'delivery_status' => DeliveryStatus::Sent,
            'external_id' => $result->firstId() ?? $message->external_id,
            'error_code' => null,
            'error_message' => null,
            'send_attempts' => $message->send_attempts + 1,
        ])->save();
        InboxEvents::fire('MessageUpdated', $message);
    }

    private function markFailed(Message $message, string $code, string $reason): void
    {
        $message->forceFill([
            'delivery_status' => DeliveryStatus::Failed,
            'error_code' => $code,
            'error_message' => mb_substr($reason, 0, 500),
        ])->save();
        InboxEvents::fire('MessageUpdated', $message);
    }
}
