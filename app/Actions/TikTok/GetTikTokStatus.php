<?php

declare(strict_types=1);

namespace App\Actions\TikTok;

use App\Enums\ChannelType;
use App\Models\Channel;
use App\Models\Comment;
use App\Models\Workspace;
use App\Services\TikTok\TikTokApproval;
use App\Services\TikTok\TikTokClient;
use Carbon\CarbonImmutable;

/**
 * Everything the TikTok card, connect dialog, settings page and mobile app need in one read.
 */
final class GetTikTokStatus
{
    public function __construct(private readonly TikTokClient $client) {}

    /**
     * @return array{configured: bool, comments_status: string, dm_review_status: string, dm_flag: bool, dm_enabled: bool, channel: ?Channel, last_comment_at: ?string, comments_today: int}
     */
    public function handle(Workspace $workspace): array
    {
        $channel = self::channel();
        $last = $channel ? Comment::query()->where('channel_id', $channel->id)->max('commented_at') : null;

        return [
            'configured' => $this->client->configured(),
            'comments_status' => TikTokApproval::commentsStatus(),
            'dm_review_status' => TikTokApproval::dmReviewStatus(),
            'dm_flag' => TikTokApproval::dmFlagEnabled($workspace),
            'dm_enabled' => TikTokApproval::dmEnabled($workspace),
            'channel' => $channel,
            'last_comment_at' => $last ? CarbonImmutable::parse($last)->toIso8601String() : null,
            'comments_today' => $channel ? Comment::query()->where('channel_id', $channel->id)->where('commented_at', '>=', now('Asia/Dhaka')->startOfDay())->count() : 0,
        ];
    }

    /** The workspace's live TikTok channel (most recent), or the latest disconnected one. */
    public static function channel(): ?Channel
    {
        return Channel::query()
            ->where('type', ChannelType::Tiktok)
            ->orderByRaw('disconnected_at IS NULL DESC')
            ->latest('connected_at')
            ->first();
    }
}
