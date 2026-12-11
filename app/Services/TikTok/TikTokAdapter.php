<?php

declare(strict_types=1);

namespace App\Services\TikTok;

use App\Enums\ChannelType;
use App\Models\Channel;
use App\Models\Comment;
use App\Services\Meta\Adapters\ChannelAdapter;
use App\Services\Meta\Data\ChannelCredentials;
use App\Services\Meta\Data\SendOptions;
use App\Services\Meta\Data\SendResult;
use App\Services\Meta\Exceptions\MetaApiException;
use App\Services\Meta\Exceptions\MetaErrorKind;

/**
 * TikTok implementation of the CHANNELS adapter contract (App\Services\Meta\Adapters\ChannelAdapter), so the shared
 * jobs (SendOutboundMessage, ReplyToComment, HideComment) can route `tiktok` channels here:
 *
 *     ChannelType::Tiktok => app(\App\Services\TikTok\TikTokAdapter::class),   // in MetaChannels::adapter()
 *
 * Differences from Meta:
 * - `$to` for DMs is the TikTok conversation_id (stored as the contact identity's `profile.conversation_id` and on
 *   the conversation's last inbound message). The business can only answer user-started conversations.
 * - TikTok comment endpoints need the video id as well; it is looked up from the stored comment row
 *   (comments.post_external_id) in the current workspace.
 * - There is no private reply (comment-to-DM is not available for Bangladesh accounts), no typing/seen support yet.
 * - $cred->accessToken is used as is; callers that hold a Channel should prefer the Channel-aware methods below,
 *   which refresh the 24 h token first.
 */
class TikTokAdapter implements ChannelAdapter
{
    public function __construct(private readonly TikTokClient $client, private readonly TikTokAccounts $accounts) {}

    public function type(): ChannelType
    {
        return ChannelType::Tiktok;
    }

    public function sendText(ChannelCredentials $cred, string $to, string $text, ?SendOptions $opts = null): SendResult
    {
        if (trim($text) === '') {
            throw MetaApiException::of(MetaErrorKind::InvalidRequest, 'Message text is empty');
        }
        $ids = [];
        foreach (self::split($text) as $part) {
            $id = $this->client->sendText($cred->accessToken, $cred->externalId, $to, $part, $opts?->replyToExternalId);
            if ($id !== '') {
                $ids[] = $id;
            }
        }

        return new SendResult($ids, $to);
    }

    public function sendContent(ChannelCredentials $cred, string $to, array $content, ?SendOptions $opts = null): SendResult
    {
        $text = self::textOf($content);
        if ($text === '') {
            throw MetaApiException::of(MetaErrorKind::Unsupported, 'Only text messages are supported on TikTok for now');
        }

        return $this->sendText($cred, $to, $text, $opts);
    }

    public function markSeen(ChannelCredentials $cred, string $to, ?string $messageId = null): void
    {
        // Optional on TikTok (sender action "mark as read"); not wired yet.
    }

    public function typing(ChannelCredentials $cred, string $to, bool $on, ?string $messageId = null): void
    {
        // Optional on TikTok (sender action "typing", auto-hides after 5 s); not wired yet.
    }

    public function replyToComment(ChannelCredentials $cred, string $commentId, string $text): string
    {
        return $this->client->replyToComment($cred->accessToken, $cred->externalId, $this->videoIdFor($commentId), $commentId, $text);
    }

    public function privateReply(ChannelCredentials $cred, string $commentId, string $text): SendResult
    {
        throw MetaApiException::of(MetaErrorKind::Unsupported, 'TikTok comment-to-DM is not available for Bangladesh accounts');
    }

    public function hideComment(ChannelCredentials $cred, string $commentId, bool $hidden): void
    {
        $this->client->hideComment($cred->accessToken, $cred->externalId, $this->videoIdFor($commentId), $commentId, $hidden);
    }

    public function fetchProfile(ChannelCredentials $cred, string $userId): ?array
    {
        return null;
    }

    /**
     * Channel-aware variants (fresh token, needs_reauth handling).
     *
     * @throws MetaApiException
     */
    public function replyToCommentFor(Channel $channel, Comment $comment, string $text): string
    {
        return $this->accounts->call($channel, fn (string $token, string $businessId) => $this->client->replyToComment(
            $token, $businessId, (string) $comment->post_external_id, (string) $comment->external_id, $text,
        ));
    }

    public function hideCommentFor(Channel $channel, Comment $comment, bool $hide): void
    {
        $this->accounts->call($channel, fn (string $token, string $businessId) => $this->client->hideComment(
            $token, $businessId, (string) $comment->post_external_id, (string) $comment->external_id, $hide,
        ));
    }

    public function sendTextFor(Channel $channel, string $conversationId, string $text, ?string $replyTo = null): SendResult
    {
        return $this->accounts->call($channel, fn (string $token, string $businessId) => $this->sendText(
            new ChannelCredentials($token, $businessId), $conversationId, $text, new SendOptions(replyToExternalId: $replyTo),
        ));
    }

    /**
     * @param  array<string, mixed>  $content
     */
    public static function textOf(array $content): string
    {
        $text = trim((string) ($content['text'] ?? ''));
        if (($content['type'] ?? 'text') === 'products' && ! empty($content['products'])) {
            foreach ((array) $content['products'] as $p) {
                $text .= "\n• ".trim((string) ($p['title'] ?? ''));
            }
        }

        return trim($text);
    }

    /**
     * TikTok has no documented DM length limit; keep messages readable (and within the 10-message budget) by
     * splitting only very long texts.
     *
     * @return list<string>
     */
    public static function split(string $text, int $limit = 1000): array
    {
        $text = trim($text);
        if (mb_strlen($text) <= $limit) {
            return [$text];
        }
        $parts = [];
        while (mb_strlen($text) > $limit) {
            $cut = mb_strrpos(mb_substr($text, 0, $limit), "\n") ?: mb_strrpos(mb_substr($text, 0, $limit), ' ') ?: $limit;
            $parts[] = trim(mb_substr($text, 0, $cut));
            $text = trim(mb_substr($text, $cut));
        }
        if ($text !== '') {
            $parts[] = $text;
        }

        return $parts;
    }

    private function videoIdFor(string $commentId): string
    {
        $videoId = Comment::query()
            ->where('channel_type', ChannelType::Tiktok)
            ->where('external_id', $commentId)
            ->value('post_external_id');

        if (! is_string($videoId) || $videoId === '') {
            throw MetaApiException::of(MetaErrorKind::InvalidRequest, 'Unknown TikTok comment (video id not found)');
        }

        return $videoId;
    }
}
