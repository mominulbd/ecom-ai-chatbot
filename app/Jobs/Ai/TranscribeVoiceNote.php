<?php

declare(strict_types=1);

namespace App\Jobs\Ai;

use App\Actions\Inbox\Realtime;
use App\Enums\AiMode;
use App\Enums\MediaKind;
use App\Events\Inbox\MessageUpdated;
use App\Jobs\Concerns\InteractsWithWorkspace;
use App\Models\MediaAsset;
use App\Models\Message;
use App\Services\Ai\AiCallContext;
use App\Services\Ai\AiGateway;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Throwable;

/**
 * Bangla voice-note transcription (queue 'media'): transcribes every untranscribed audio attachment of a message
 * through the gateway, stores the transcript on the attachment (content.attachments[].transcript) and on the media
 * asset, broadcasts `message.updated`, then triggers the AI reply when the conversation is AI-active.
 */
final class TranscribeVoiceNote implements ShouldQueue
{
    use InteractsWithWorkspace, Queueable;

    public int $tries = 2;

    /** @var list<int> */
    public array $backoff = [10];

    public int $timeout = 120;

    public function __construct(public string $messageId, ?string $workspaceId = null)
    {
        $this->workspaceId = $workspaceId
            ?? CurrentWorkspace::id()
            ?? (string) DB::table('messages')->where('id', $messageId)->value('workspace_id');
        $this->onQueue('media');
    }

    public function handle(AiGateway $ai): void
    {
        $message = Message::query()->with('conversation')->find($this->messageId);
        if ($message === null) {
            return;
        }

        $content = (array) $message->content;
        $attachments = (array) ($content['attachments'] ?? []);
        $changed = false;
        $transcripts = [];

        foreach ($attachments as $i => $a) {
            $a = (array) $a;
            if (($a['kind'] ?? null) !== MediaKind::Audio->value || filled($a['transcript'] ?? null)) {
                if (filled($a['transcript'] ?? null)) {
                    $transcripts[] = (string) $a['transcript'];
                }

                continue;
            }

            $path = null;
            try {
                $path = $this->localCopy($a);
                $result = $ai->transcribe($path, language: 'bn', context: new AiCallContext(conversationId: $message->conversation_id, messageId: $message->id));
                $text = trim($result->text);
                $a['transcript'] = $text;
                unset($a['transcript_failed']);
                $transcripts[] = $text;
                if (! empty($a['media_asset_id'])) {
                    MediaAsset::query()->whereKey($a['media_asset_id'])->update(['transcript' => $text]);
                }
            } catch (Throwable $e) {
                report($e);
                $a['transcript_failed'] = true;
            } finally {
                if ($path !== null && str_starts_with($path, sys_get_temp_dir())) {
                    @unlink($path);
                }
            }

            $attachments[$i] = $a;
            $changed = true;
        }

        if (! $changed) {
            return;
        }

        $content['attachments'] = array_values($attachments);
        $message->forceFill([
            'content' => $content,
            'text' => filled($message->text) ? $message->text : (implode(' ', array_filter($transcripts)) ?: null),
        ])->save();
        Realtime::dispatch(new MessageUpdated($message));

        $c = $message->conversation;
        if ($c !== null && $c->ai_mode === AiMode::Ai && $message->sender_type->value === 'customer') {
            GenerateAiReply::dispatch($c->id, $message->id, $this->workspaceId);
        }
    }

    /**
     * A local file path for the audio: the stored media asset, else a download of the attachment URL.
     *
     * @param  array<string, mixed>  $a
     */
    private function localCopy(array $a): string
    {
        if (! empty($a['media_asset_id']) && ($asset = MediaAsset::query()->whereKey($a['media_asset_id'])->first())) {
            $disk = Storage::disk($asset->disk);
            if (config("filesystems.disks.{$asset->disk}.driver") === 'local') {
                return $disk->path($asset->storage_key);
            }
            $tmp = tempnam(sys_get_temp_dir(), 'voice').'.'.(pathinfo((string) $asset->file_name, PATHINFO_EXTENSION) ?: 'ogg');
            file_put_contents($tmp, (string) $disk->get($asset->storage_key));

            return $tmp;
        }

        if (empty($a['url'])) {
            throw new \RuntimeException('Voice note has no stored file or URL.');
        }
        $tmp = tempnam(sys_get_temp_dir(), 'voice').'.ogg';
        file_put_contents($tmp, Http::timeout(30)->get((string) $a['url'])->throw()->body());

        return $tmp;
    }
}
