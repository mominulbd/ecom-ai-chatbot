<?php

declare(strict_types=1);

namespace App\Services\TikTok;

use App\Models\Channel;
use Illuminate\Support\Facades\Cache;
use Throwable;

/**
 * Owned TikTok videos (Accounts API /business/video/list/) with a short cache, used for comment context (caption,
 * thumbnail, link) and the videos list. Webhook-first by design: the app-wide Accounts API budget is 600 QPM.
 */
class TikTokVideos
{
    public const int TTL = 600;

    public function __construct(private readonly TikTokClient $client, private readonly TikTokAccounts $accounts) {}

    /**
     * @return array{videos: list<array{id: string, caption: ?string, thumbnail_url: ?string, share_url: ?string, created_at: ?string, comments: ?int, likes: ?int, views: ?int}>, cursor: ?int, has_more: bool}
     */
    public function page(Channel $channel, ?int $cursor = null, int $perPage = 20): array
    {
        $key = 'tiktok:videos:'.$channel->id.':'.($cursor ?? 0).':'.$perPage;

        return Cache::remember($key, self::TTL, function () use ($channel, $cursor, $perPage): array {
            $page = $this->accounts->call($channel, fn (string $token, string $businessId) => $this->client->listVideos($token, $businessId, $cursor, $perPage));

            return [
                'videos' => array_map(self::normalize(...), $page['videos']),
                'cursor' => $page['cursor'],
                'has_more' => $page['has_more'],
            ];
        });
    }

    /**
     * Best-effort lookup in the first pages of recent videos. Never throws.
     *
     * @return array{id: string, caption: ?string, thumbnail_url: ?string, share_url: ?string, created_at: ?string, comments: ?int, likes: ?int, views: ?int}|null
     */
    public function find(Channel $channel, string $videoId): ?array
    {
        try {
            $cursor = null;
            for ($i = 0; $i < 3; $i++) {
                $page = $this->page($channel, $cursor);
                foreach ($page['videos'] as $v) {
                    if ($v['id'] === $videoId) {
                        return $v;
                    }
                }
                if (! $page['has_more'] || $page['cursor'] === null) {
                    break;
                }
                $cursor = $page['cursor'];
            }
        } catch (Throwable $e) {
            report($e);
        }

        return null;
    }

    /**
     * @param  array<string, mixed>  $v
     * @return array{id: string, caption: ?string, thumbnail_url: ?string, share_url: ?string, created_at: ?string, comments: ?int, likes: ?int, views: ?int}
     */
    public static function normalize(array $v): array
    {
        $created = isset($v['create_time']) && is_numeric($v['create_time']) ? (int) $v['create_time'] : null;

        return [
            'id' => (string) ($v['item_id'] ?? $v['id'] ?? ''),
            'caption' => isset($v['caption']) ? (string) $v['caption'] : null,
            'thumbnail_url' => isset($v['thumbnail_url']) ? (string) $v['thumbnail_url'] : null,
            'share_url' => isset($v['share_url']) ? (string) $v['share_url'] : null,
            'created_at' => $created !== null ? date(DATE_ATOM, $created) : null,
            'comments' => isset($v['comments']) ? (int) $v['comments'] : null,
            'likes' => isset($v['likes']) ? (int) $v['likes'] : null,
            'views' => isset($v['video_views']) ? (int) $v['video_views'] : null,
        ];
    }
}
