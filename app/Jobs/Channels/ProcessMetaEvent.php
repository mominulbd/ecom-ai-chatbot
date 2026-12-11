<?php

declare(strict_types=1);

namespace App\Jobs\Channels;

use App\Actions\Channels\ApplyChannelAccountEvent;
use App\Actions\Channels\ApplyWhatsappTemplateUpdate;
use App\Actions\Channels\RecordDeliveryStatus;
use App\Actions\Channels\RecordInboundComment;
use App\Actions\Channels\RecordInboundMessage;
use App\Enums\ChannelType;
use App\Enums\WebhookStatus;
use App\Models\Channel;
use App\Models\WebhookEvent;
use App\Services\Channels\Data\InboundCommentData;
use App\Services\Channels\Data\InboundMessageData;
use App\Services\Channels\Data\InboundStatusData;
use App\Services\Channels\Data\InboundTemplateData;
use App\Services\Channels\Data\ParsedEvent;
use App\Services\Meta\WebhookParser;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Processes one stored Meta webhook body (queue 'webhooks'). Cross-tenant by nature: each item is routed to
 * its live channel (bypassing the tenant scope for the lookup) and then handled inside that channel's
 * workspace. Items are idempotent (unique external ids + a per-item cache marker), so retries and admin
 * replays (App\Actions\Workspace\Admin\ReplayWebhookEvents) are safe.
 */
class ProcessMetaEvent implements ShouldQueue
{
    use Queueable;

    public int $tries = 5;

    /** @var list<int> */
    public array $backoff = [5, 30, 120, 600];

    public function __construct(public string $webhookEventId)
    {
        $this->onQueue('webhooks');
    }

    public function handle(
        RecordInboundMessage $messages,
        RecordInboundComment $comments,
        RecordDeliveryStatus $statuses,
        ApplyWhatsappTemplateUpdate $templates,
        ApplyChannelAccountEvent $accounts,
    ): void {
        $event = WebhookEvent::query()->find($this->webhookEventId);
        if ($event === null || in_array($event->status, [WebhookStatus::Processed, WebhookStatus::Ignored], true)) {
            return;
        }
        $event->forceFill(['status' => WebhookStatus::Processing, 'attempts' => $event->attempts + 1, 'last_attempt_at' => now()])->save();

        $parser = new WebhookParser((string) config('services.meta.app_id') ?: null, (string) config('services.meta.instagram_app_id') ?: null);
        $items = $parser->parse((array) $event->body);
        $workspaceId = null;
        $handled = 0;

        try {
            foreach ($items as $item) {
                $marker = 'channels:item:'.hash('sha256', $item->dedupeKey);
                if (Cache::has($marker)) {
                    continue;
                }
                foreach ($this->channelsFor($item) as $channel) {
                    $workspaceId ??= (string) $channel->workspace_id;
                    CurrentWorkspace::runAs((string) $channel->workspace_id, function () use ($channel, $item, $messages, $comments, $statuses, $templates, $accounts): void {
                        match (true) {
                            $item->data instanceof InboundMessageData => $messages->handle($channel, $item->data),
                            $item->data instanceof InboundCommentData => $comments->handle($channel, $item->data),
                            $item->data instanceof InboundStatusData => $statuses->handle($channel, $item->data),
                            $item->data instanceof InboundTemplateData => $templates->handle($channel, $item->data),
                            default => $accounts->handle($channel, (string) $item->event, (array) $item->data),
                        };
                    });
                    $handled++;
                }
                Cache::put($marker, 1, now()->addDays(2));
            }
        } catch (Throwable $e) {
            $event->forceFill(['status' => WebhookStatus::Failed, 'error' => mb_substr($e::class.': '.$e->getMessage(), 0, 2000), 'workspace_id' => $workspaceId])->save();

            throw $e;
        }

        $event->forceFill([
            'status' => $handled > 0 ? WebhookStatus::Processed : WebhookStatus::Ignored,
            'error' => $handled > 0 || $parser->ignored === [] ? null : 'ignored: '.implode(', ', array_keys($parser->ignored)),
            'workspace_id' => $workspaceId ?? $event->workspace_id,
            'processed_at' => now(),
        ])->save();
    }

    /**
     * Live channels an item belongs to. Template events fan out to every number of the WABA.
     *
     * @return list<Channel>
     */
    private function channelsFor(ParsedEvent $item): array
    {
        return CurrentWorkspace::bypass(function () use ($item): array {
            $q = Channel::query()->whereNull('disconnected_at');
            if ($item->kind === ParsedEvent::TEMPLATE || ($item->kind === ParsedEvent::ACCOUNT && $item->channelType === ChannelType::Whatsapp && $item->accountId === $item->parentAccountId)) {
                return array_values($q->where('type', ChannelType::Whatsapp->value)->where('external_parent_id', $item->parentAccountId)->get()->all());
            }
            $channel = $q->where('type', $item->channelType->value)->where('external_id', $item->accountId)->first();
            if ($channel === null) {
                Log::info('channels.webhook.no_channel', ['type' => $item->channelType->value, 'kind' => $item->kind]);
            }

            return $channel ? [$channel] : [];
        });
    }

    public function failed(?Throwable $e): void
    {
        CurrentWorkspace::bypass(fn () => WebhookEvent::query()->whereKey($this->webhookEventId)->update([
            'status' => WebhookStatus::Failed->value,
            'error' => mb_substr((string) $e?->getMessage(), 0, 2000),
        ]));
    }
}
