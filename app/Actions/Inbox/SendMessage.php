<?php

declare(strict_types=1);

namespace App\Actions\Inbox;

use App\Enums\AiMode;
use App\Enums\ChannelStatus;
use App\Enums\ConversationStatus;
use App\Enums\DeliveryStatus;
use App\Enums\MediaKind;
use App\Enums\MediaStatus;
use App\Enums\MessageDirection;
use App\Enums\SenderType;
use App\Events\Inbox\MessageCreated;
use App\Exceptions\DomainException;
use App\Models\Conversation;
use App\Models\MediaAsset;
use App\Models\Message;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * Agent reply from the inbox composer (legacy messages.service send()).
 *
 * - Enforces the 24 h window (WhatsApp outside it: template only, see App\Actions\Channels\SendWhatsappTemplate).
 * - Idempotent by `client_message_id` (retries return the same message, no duplicate send).
 * - "Echo auto-pause": an agent reply takes the thread over from the AI and assigns it to the agent if unassigned.
 * - Reopens a resolved thread.
 * - Persists the message (status queued) BEFORE dispatching App\Jobs\Channels\SendOutboundMessage on 'outbound'.
 */
final class SendMessage
{
    public function __construct(private readonly RecordSystemEvent $events, private readonly UpdateConversationStatus $status) {}

    /**
     * @param  array{text?: ?string, client_message_id?: ?string, attachments?: list<UploadedFile>}  $data
     */
    public function handle(Conversation $conversation, User $actor, array $data): Message
    {
        $clientId = $data['client_message_id'] ?? null;
        $key = $clientId ? 'agent:'.$clientId : null;

        if ($key && ($existing = Message::query()->where('idempotency_key', $key)->first())) {
            if ($existing->conversation_id !== $conversation->id) {
                throw DomainException::make('CONFLICT', __('inbox.errors.client_id_reused'), 409);
            }

            return $existing->load('sender');
        }

        $this->assertChannelUsable($conversation);
        MessagingWindow::assertAgentCanSend($conversation);

        $text = trim((string) ($data['text'] ?? ''));
        $attachments = array_map(fn (UploadedFile $f) => $this->storeAttachment($f, $actor), $data['attachments'] ?? []);
        $content = $attachments === []
            ? ['type' => 'text', 'text' => $text]
            : ['type' => 'media', 'text' => $text !== '' ? $text : null, 'attachments' => $attachments];

        $message = DB::transaction(function () use ($conversation, $actor, $content, $text, $attachments, $clientId, $key): Message {
            /** @var Conversation $c */
            $c = Conversation::query()->whereKey($conversation->id)->lockForUpdate()->firstOrFail();
            $takingOver = $c->ai_mode === AiMode::Ai;

            if ($takingOver) {
                $this->events->handle($c, 'takeover', ['name' => $actor->name], $actor);
            }
            if ($c->status === ConversationStatus::Closed) {
                $this->status->handle($c, $actor, ConversationStatus::Open, withEvent: false);
                $c->refresh();
            }

            $m = Message::query()->create([
                'conversation_id' => $c->id,
                'channel_id' => $c->channel_id,
                'direction' => MessageDirection::Outbound,
                'sender_type' => SenderType::Agent,
                'sender_user_id' => $actor->id,
                'origin' => 'app',
                'content' => $content,
                'text' => $text !== '' ? $text : null,
                'delivery_status' => DeliveryStatus::Queued,
                'client_message_id' => $clientId,
                'idempotency_key' => $key,
                'sent_at' => now(),
            ]);

            $preview = $text !== '' ? Str::limit(preg_replace('/\s+/', ' ', $text) ?? $text, 140) : '['.($attachments[0]['kind'] ?? 'file').']';
            $c->forceFill([
                'last_message_at' => $m->sent_at,
                'last_message_preview' => $preview,
                'last_message_direction' => MessageDirection::Outbound,
                'unread_count' => 0,
                'ai_mode' => AiMode::Human,
                'ai_paused_reason' => $takingOver ? 'takeover' : $c->ai_paused_reason,
                'assignee_user_id' => $c->assignee_user_id ?? $actor->id,
            ])->save();

            Realtime::dispatch(new MessageCreated($m->load('sender')));
            BroadcastConversation::updated($c);

            return $m;
        });

        self::dispatchOutbound($message);

        return $message->load('sender');
    }

    /** Hand the queued message to the CHANNELS send pipeline (no-op until that domain ships the job). */
    public static function dispatchOutbound(Message $m): void
    {
        $job = 'App\\Jobs\\Channels\\SendOutboundMessage';
        if (class_exists($job)) {
            dispatch(new $job((string) $m->id));
        }
    }

    private function assertChannelUsable(Conversation $c): void
    {
        $channel = $c->channel;
        if (! $channel || $channel->status === ChannelStatus::Disconnected || $channel->disconnected_at !== null) {
            throw DomainException::make('CHANNEL_DISCONNECTED', __('inbox.errors.channel_disconnected'), 409);
        }
        if ($channel->status === ChannelStatus::NeedsReauth) {
            throw DomainException::make('CHANNEL_NEEDS_REAUTH', __('inbox.errors.channel_needs_reauth'), 409);
        }
    }

    /**
     * @return array<string, mixed>
     */
    private function storeAttachment(UploadedFile $file, User $actor): array
    {
        $disk = config('filesystems.default') === 'local' ? 'public' : (string) config('filesystems.default');
        $mime = (string) $file->getMimeType();
        $kind = match (true) {
            str_starts_with($mime, 'image/') => MediaKind::Image,
            str_starts_with($mime, 'audio/') => MediaKind::Audio,
            str_starts_with($mime, 'video/') => MediaKind::Video,
            default => MediaKind::File,
        };
        $key = $file->store('inbox/'.Str::uuid7()->toString(), $disk);

        $asset = MediaAsset::query()->create([
            'kind' => $kind,
            'purpose' => 'message_attachment',
            'disk' => $disk,
            'bucket' => $disk,
            'storage_key' => (string) $key,
            'file_name' => $file->getClientOriginalName(),
            'mime_type' => $mime,
            'size_bytes' => (int) $file->getSize(),
            'status' => MediaStatus::Ready,
            'created_by' => $actor->id,
        ]);

        return [
            'kind' => $kind->value,
            'media_asset_id' => (string) $asset->id,
            'url' => Storage::disk($disk)->url((string) $key),
            'mime_type' => $mime,
            'file_name' => $asset->file_name,
            'size_bytes' => $asset->size_bytes,
            'duration_sec' => null,
        ];
    }
}
