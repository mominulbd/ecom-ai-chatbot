<?php

declare(strict_types=1);

namespace App\Jobs\Channels;

use App\Actions\Channels\ChannelStatusUpdater;
use App\Actions\Inbox\Realtime;
use App\Enums\AiMode;
use App\Enums\ChannelStatus;
use App\Enums\ChannelType;
use App\Enums\ConversationStatus;
use App\Enums\DeliveryStatus;
use App\Enums\MessageDirection;
use App\Enums\ReplyActor;
use App\Enums\SenderType;
use App\Events\Inbox\CommentUpdated;
use App\Events\Inbox\ConversationCreated;
use App\Events\Inbox\MessageCreated;
use App\Jobs\Concerns\InteractsWithWorkspace;
use App\Models\Channel;
use App\Models\Comment;
use App\Models\Contact;
use App\Models\ContactIdentity;
use App\Models\Conversation;
use App\Models\Message;
use App\Services\Channels\SendRateLimiter;
use App\Services\Meta\Data\ChannelCredentials;
use App\Services\Meta\Data\SendResult;
use App\Services\Meta\Exceptions\MetaApiException;
use App\Services\Meta\Exceptions\MetaErrorKind;
use App\Services\Meta\MetaChannels;
use App\Services\TikTok\TikTokAdapter;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Public reply or private reply (DM opener) to a Facebook Page / Instagram comment (queue 'outbound';
 * legacy domain/comment-replies.ts). The intended reply is already stored on the comment by the caller
 * (App\Actions\Inbox\CommentActions); this job performs the Graph call and writes back the reply id, or `error`.
 *
 * Private replies: exactly one per comment within 7 days (a cache marker guards against double sends on retry),
 * and the DM is recorded in a Messenger / Instagram conversation of the same account.
 */
class ReplyToComment implements ShouldQueue
{
    use InteractsWithWorkspace, Queueable;

    public int $tries = 6;

    /** @var list<int> */
    public array $backoff = [5, 30, 120];

    public function __construct(public string $commentId, public string $text, public bool $private = false, public string $by = 'agent')
    {
        $this->workspaceId = (string) (CurrentWorkspace::id()
            ?? CurrentWorkspace::bypass(fn () => Comment::query()->whereKey($commentId)->value('workspace_id')));
        $this->onQueue('outbound');
    }

    public function handle(MetaChannels $meta, SendRateLimiter $limiter, ChannelStatusUpdater $channels): void
    {
        $c = Comment::query()->find($this->commentId);
        $channel = $c ? Channel::query()->find($c->channel_id) : null;
        if ($c === null || $channel === null) {
            return;
        }
        if ($this->private ? $c->private_reply_conversation_id !== null : $c->public_reply_external_id !== null) {
            return; // already done
        }
        if ($channel->status !== ChannelStatus::Active || $channel->disconnected_at !== null) {
            $this->recordError($c, 'channel_'.$channel->status->value);

            return;
        }
        if ($this->private && $c->commented_at->copy()->addDays(7)->isPast()) {
            $this->recordError($c, 'private_reply_expired');

            return;
        }

        $wait = $limiter->acquire($this->private ? 'private_reply' : 'comment_reply', (string) $channel->id);
        if ($wait > 0) {
            $this->release($wait);

            return;
        }

        $adapter = $meta->adapter($channel->type);
        $marker = 'channels:private-reply:'.$c->id;
        try {
            if ($this->private) {
                if (! Cache::add($marker, 1, now()->addDays(7))) {
                    return;
                }
                $result = $adapter->privateReply(ChannelCredentials::fromChannel($channel), $c->external_id, $this->text);
                $this->recordPrivate($c, $channel, $result);
            } else {
                $id = $adapter instanceof TikTokAdapter
                    ? $adapter->replyToCommentFor($channel, $c, $this->text)
                    : $adapter->replyToComment(ChannelCredentials::fromChannel($channel), $c->external_id, $this->text);
                $c->refresh()->forceFill([
                    'public_reply_text' => $this->text,
                    'public_reply_by' => ReplyActor::tryFrom($this->by) ?? ReplyActor::Agent,
                    'public_reply_external_id' => $id,
                    'public_replied_at' => $c->public_replied_at ?? now(),
                    'error' => null,
                ])->save();
                Realtime::dispatch(new CommentUpdated($c));
            }
        } catch (MetaApiException $e) {
            // Ambiguous outcomes keep the marker: a second DM would break Meta's one-reply rule.
            if ($this->private && ! $e->ambiguous()) {
                Cache::forget($marker);
            }
            if (in_array($e->kind, [MetaErrorKind::RateLimited, MetaErrorKind::Temporary], true) && $this->attempts() < 4) {
                $this->release(max(5, (int) ($e->retryAfterSeconds ?? 30)));

                return;
            }
            if (in_array($e->kind, [MetaErrorKind::TokenInvalid, MetaErrorKind::Permission], true)) {
                $channels->needsReauth($channel, 'token_invalid', $e->shortCode().' '.$e->getMessage());
            }
            $this->recordError($c, $e->errorCode().': '.$e->shortCode());
        }
    }

    private function recordPrivate(Comment $c, Channel $channel, SendResult $result): void
    {
        DB::transaction(function () use ($c, $channel, $result): void {
            $conversationId = null;
            $contactId = $c->contact_id;
            $recipient = $result->recipientId;
            $dmType = $channel->type === ChannelType::FbComments ? ChannelType::Messenger : ChannelType::Instagram;
            $dm = $channel->type === ChannelType::Instagram
                ? $channel
                : Channel::query()->where('type', $dmType->value)->where('external_id', $channel->external_id)->whereNull('disconnected_at')->first();

            if ($recipient !== null && $dm !== null) {
                $identity = ContactIdentity::query()->where('channel_id', $dm->id)->where('external_user_id', $recipient)->first();
                if ($identity === null) {
                    $contact = $contactId ? Contact::query()->find($contactId) : null;
                    $contact ??= Contact::query()->create(['display_name' => $c->author_name ?: 'Customer']);
                    $identity = ContactIdentity::query()->create([
                        'contact_id' => $contact->id,
                        'channel_id' => $dm->id,
                        'channel_type' => $dmType->value,
                        'external_user_id' => $recipient,
                    ]);
                }
                $contactId = $identity->contact_id;
                $conv = Conversation::query()->where('contact_identity_id', $identity->id)->where('status', '!=', ConversationStatus::Closed->value)->first();
                $isNew = $conv === null;
                $conv ??= Conversation::query()->create([
                    'contact_id' => $identity->contact_id,
                    'contact_identity_id' => $identity->id,
                    'channel_id' => $dm->id,
                    'channel_type' => $dmType->value,
                    'status' => ConversationStatus::Open,
                    'ai_mode' => AiMode::Ai,
                ]);
                $conversationId = $conv->id;
                $msg = Message::query()->firstOrCreate(['idempotency_key' => 'comment-private:'.$c->id], [
                    'conversation_id' => $conv->id,
                    'channel_id' => $dm->id,
                    'direction' => MessageDirection::Outbound,
                    'sender_type' => $this->by === 'ai' ? SenderType::Ai : SenderType::Agent,
                    'origin' => 'app',
                    'content' => ['type' => 'text', 'text' => $this->text],
                    'text' => $this->text,
                    'external_id' => $result->firstId(),
                    'delivery_status' => DeliveryStatus::Sent,
                    'sent_at' => now(),
                ]);
                $conv->forceFill(['last_message_at' => now(), 'last_message_preview' => Str::limit($this->text, 140), 'last_message_direction' => MessageDirection::Outbound])->save();
                Realtime::dispatch(new MessageCreated($msg));
                if ($isNew) {
                    Realtime::dispatch(new ConversationCreated($conv));
                }
            }

            $c->refresh()->forceFill([
                'private_reply_text' => $this->text,
                'private_reply_by' => ReplyActor::tryFrom($this->by) ?? ReplyActor::Agent,
                'private_replied_at' => $c->private_replied_at ?? now(),
                'private_reply_conversation_id' => $conversationId,
                'contact_id' => $contactId,
                'error' => null,
            ])->save();
            Realtime::dispatch(new CommentUpdated($c));
        });
    }

    private function recordError(Comment $c, string $error): void
    {
        $c->forceFill(['error' => mb_substr($error, 0, 500)])->save();
        Realtime::dispatch(new CommentUpdated($c));
    }

    public function failed(?\Throwable $e): void
    {
        CurrentWorkspace::runAs($this->workspaceId, function () use ($e): void {
            $c = Comment::query()->find($this->commentId);
            if ($c !== null) {
                $this->recordError($c, 'CHANNEL_API_ERROR: '.mb_substr((string) $e?->getMessage(), 0, 200));
            }
        });
    }
}
