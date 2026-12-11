<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Admin;

use App\Enums\ActorType;
use App\Enums\DeliveryStatus;
use App\Models\Message;
use App\Services\Workspace\AdminDeliveryErrors;
use App\Support\Audit;
use App\Support\Tenancy\CurrentWorkspace;

/**
 * Retry failed outbound messages of one error group (last 24 h) through the channels send job
 * (App\Jobs\Channels\SendOutboundMessage). Groups that are unsafe to retry are refused.
 */
final class RetryFailedMessages
{
    public const string SEND_JOB = 'App\\Jobs\\Channels\\SendOutboundMessage';

    public function handle(string $channelType, string $errorCode): int
    {
        $explain = AdminDeliveryErrors::explain($channelType, $errorCode);

        if (! $explain['retryable']) {
            return 0;
        }

        $messages = CurrentWorkspace::bypass(fn () => Message::query()
            ->where('delivery_status', DeliveryStatus::Failed)
            ->where('error_code', $errorCode === 'unknown' ? null : $errorCode)
            ->where('created_at', '>=', now()->subDay())
            ->whereHas('channel', fn ($q) => $q->where('type', $channelType))
            ->limit(500)
            ->get());

        foreach ($messages as $message) {
            $message->forceFill(['delivery_status' => DeliveryStatus::Queued, 'error_code' => null, 'error_message' => null])->save();

            if (class_exists(self::SEND_JOB)) {
                dispatch(new (self::SEND_JOB)($message->id));
            }
        }

        Audit::record('admin.messages_retried', 'messages', ['channel' => $channelType, 'error_code' => $errorCode, 'count' => $messages->count()],
            actor: ActorType::PlatformAdmin);

        return $messages->count();
    }
}
