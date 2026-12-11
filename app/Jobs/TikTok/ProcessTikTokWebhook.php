<?php

declare(strict_types=1);

namespace App\Jobs\TikTok;

use App\Actions\TikTok\IngestTikTokComment;
use App\Actions\TikTok\IngestTikTokMessage;
use App\Enums\ChannelType;
use App\Enums\WebhookStatus;
use App\Models\Channel;
use App\Models\WebhookEvent;
use App\Services\TikTok\TikTokApproval;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Throwable;

/**
 * Processes one stored TikTok webhook (queue `webhooks`). Envelope (official docs):
 *   {client_key, event, create_time, user_openid, content: "<JSON string>"}
 * user_openid = the authorized account's open_id = channels.external_id.
 *
 * Events: comment.update (Accounts API) · im_receive_msg / im_send_msg (Business Messaging, only when DMs are enabled
 * for the workspace). Everything else is stored and marked ignored.
 */
class ProcessTikTokWebhook implements ShouldQueue
{
    use Queueable;

    public int $tries = 5;

    /** @var list<int> */
    public array $backoff = [10, 30, 120, 600];

    public function __construct(public string $webhookEventId)
    {
        $this->onQueue('webhooks');
    }

    public function handle(IngestTikTokComment $comments, IngestTikTokMessage $messages): void
    {
        $event = WebhookEvent::query()->find($this->webhookEventId);
        if ($event === null || in_array($event->status, [WebhookStatus::Processed, WebhookStatus::Ignored], true)) {
            return;
        }
        $event->forceFill(['status' => WebhookStatus::Processing, 'attempts' => $event->attempts + 1, 'last_attempt_at' => now()])->save();

        $body = (array) $event->body;
        $name = (string) ($body['event'] ?? '');
        $openId = (string) ($body['user_openid'] ?? '');
        $content = self::decode($body['content'] ?? null);

        /** @var Channel|null $channel */
        $channel = $openId === '' ? null : CurrentWorkspace::bypass(fn () => Channel::query()
            ->where('type', ChannelType::Tiktok)
            ->where('external_id', $openId)
            ->whereNull('disconnected_at')
            ->first());

        if ($channel === null || $content === null) {
            $event->forceFill(['status' => WebhookStatus::Ignored, 'processed_at' => now(), 'error' => $channel === null ? 'unknown_account' : 'invalid_content'])->save();

            return;
        }

        try {
            $handled = CurrentWorkspace::runAs($channel->workspace_id, function () use ($channel, $name, $content, $comments, $messages): bool {
                $channel->refresh();

                if ($name === 'comment.update') {
                    $comments->handle($channel, $content);

                    return true;
                }

                return match ($name) {
                    'im_receive_msg', 'im_send_msg' => TikTokApproval::dmEnabled($channel->workspace_id)
                        && $messages->handle($channel, $content, echo: $name === 'im_send_msg') !== null,
                    default => false,
                };
            });
        } catch (Throwable $e) {
            $event->forceFill(['status' => WebhookStatus::Failed, 'error' => mb_substr($e->getMessage(), 0, 1000), 'workspace_id' => $channel->workspace_id])->save();
            throw $e;
        }

        $event->forceFill([
            'status' => $handled ? WebhookStatus::Processed : WebhookStatus::Ignored,
            'workspace_id' => $channel->workspace_id,
            'processed_at' => now(),
            'error' => null,
        ])->save();
    }

    /**
     * `content` is a JSON string; ids are 19-digit numbers, so decode big ints as strings.
     *
     * @return array<string, mixed>|null
     */
    public static function decode(mixed $content): ?array
    {
        if (is_array($content)) {
            return $content;
        }
        if (! is_string($content) || $content === '') {
            return null;
        }
        $decoded = json_decode($content, true, 64, JSON_BIGINT_AS_STRING);
        if (! is_array($decoded)) {
            return null;
        }
        foreach (['comment_id', 'video_id', 'parent_comment_id'] as $k) {
            if (isset($decoded[$k]) && (is_int($decoded[$k]) || is_float($decoded[$k]))) {
                $decoded[$k] = is_float($decoded[$k]) ? number_format($decoded[$k], 0, '', '') : (string) $decoded[$k];
            }
        }

        return $decoded;
    }
}
