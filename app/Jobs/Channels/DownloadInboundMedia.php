<?php

declare(strict_types=1);

namespace App\Jobs\Channels;

use App\Actions\Inbox\Realtime;
use App\Enums\MediaKind;
use App\Enums\MediaStatus;
use App\Events\Inbox\MessageUpdated;
use App\Jobs\Concerns\InteractsWithWorkspace;
use App\Models\MediaAsset;
use App\Models\Message;
use App\Services\Channels\MediaStore;
use App\Services\Meta\Adapters\WhatsappAdapter;
use App\Services\Meta\Data\ChannelCredentials;
use App\Services\Meta\GraphClient;
use App\Services\Meta\MetaChannels;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/**
 * Copies inbound media off Meta's expiring CDN (or resolves a WhatsApp media id) into our storage (queue
 * 'media'), links the stored URL into the message content, and for voice notes dispatches
 * App\Jobs\Ai\TranscribeVoiceNote(messageId), which also releases the AI turn held for the transcript.
 */
class DownloadInboundMedia implements ShouldQueue
{
    use InteractsWithWorkspace, Queueable;

    public const int MAX_BYTES = 25 * 1024 * 1024;

    public int $tries = 4;

    /** @var list<int> */
    public array $backoff = [10, 60, 300];

    public function __construct(
        public string $mediaAssetId,
        public string $messageId,
        public ?string $providerMediaId = null,
        public bool $transcribe = false,
    ) {
        $this->workspaceId = (string) CurrentWorkspace::id();
        $this->onQueue('media');
    }

    public function handle(MetaChannels $meta, GraphClient $graph): void
    {
        $asset = MediaAsset::query()->find($this->mediaAssetId);
        $message = Message::query()->with('channel')->find($this->messageId);
        if ($asset === null || $message === null || $asset->status === MediaStatus::Ready) {
            return;
        }

        $channel = $message->channel;
        if ($this->providerMediaId !== null) {
            $adapter = $meta->adapter($channel->type);
            if (! $adapter instanceof WhatsappAdapter) {
                return;
            }
            $file = $adapter->downloadMedia(ChannelCredentials::fromChannel($channel), $this->providerMediaId, self::MAX_BYTES);
        } elseif ($asset->source_url !== null) {
            $file = $graph->download($asset->source_url, null, self::MAX_BYTES);
        } else {
            $asset->forceFill(['status' => MediaStatus::Failed])->save();

            return;
        }

        $mime = $file['mime_type'] ?? $asset->mime_type;
        $key = $asset->storage_key.'.'.MediaStore::extensionFor($mime);
        Storage::disk($asset->disk)->put($key, $file['body']);
        $asset->forceFill([
            'storage_key' => $key,
            'mime_type' => $mime ?: 'application/octet-stream',
            'size_bytes' => strlen($file['body']),
            'checksum_sha256' => hash('sha256', $file['body']),
            'status' => MediaStatus::Ready,
        ])->save();

        $url = MediaStore::publicUrl($asset);
        DB::transaction(function () use ($asset, $url, $mime): void {
            $m = Message::query()->whereKey($this->messageId)->lockForUpdate()->first();
            if ($m === null) {
                return;
            }
            $content = (array) $m->content;
            foreach ((array) ($content['attachments'] ?? []) as $i => $a) {
                if (($a['media_asset_id'] ?? null) === (string) $asset->id) {
                    $content['attachments'][$i] = [...$a, 'url' => $url, 'mime_type' => $mime, 'size_bytes' => $asset->size_bytes];
                }
            }
            $m->forceFill(['content' => $content])->save();
            Realtime::dispatch(new MessageUpdated($m));
        });

        if ($this->transcribe && $asset->kind === MediaKind::Audio && class_exists('App\\Jobs\\Ai\\TranscribeVoiceNote')) {
            $job = 'App\\Jobs\\Ai\\TranscribeVoiceNote';
            dispatch(new $job($this->messageId));
        }
    }

    public function failed(?\Throwable $e): void
    {
        CurrentWorkspace::runAs($this->workspaceId, fn () => MediaAsset::query()->whereKey($this->mediaAssetId)->update(['status' => MediaStatus::Failed->value]));
    }
}
