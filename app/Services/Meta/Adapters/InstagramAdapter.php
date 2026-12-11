<?php

declare(strict_types=1);

namespace App\Services\Meta\Adapters;

use App\Enums\ChannelType;
use App\Services\Meta\Data\ChannelCredentials;
use App\Services\Meta\Exceptions\MetaApiException;
use App\Services\Meta\Exceptions\MetaErrorKind;
use App\Services\Meta\TextSplitter;

/**
 * Instagram API with Instagram Login (graph.instagram.com, Bearer IG user token): DMs and comments of one
 * Instagram professional account.
 */
class InstagramAdapter extends SendApiAdapter
{
    public function type(): ChannelType
    {
        return ChannelType::Instagram;
    }

    protected function supportsButtonTemplate(): bool
    {
        return false;
    }

    /**
     * @param  array<string, mixed>  $extra
     * @return array<string, mixed>
     */
    private function opts(ChannelCredentials $cred, array $extra = []): array
    {
        return ['host' => 'instagram', 'token' => $cred->accessToken, 'bearer' => true, ...$extra];
    }

    protected function post(ChannelCredentials $cred, array $body): array
    {
        return $this->graph->post('/'.$cred->externalId.'/messages', $this->opts($cred, ['json' => $body]));
    }

    public function fetchProfile(ChannelCredentials $cred, string $userId): ?array
    {
        $p = $this->graph->get('/'.$userId, $this->opts($cred, ['query' => [
            'fields' => 'name,username,profile_pic,follower_count,is_user_follow_business,is_business_follow_user,is_verified_user',
        ]]));

        return [
            'name' => $p['name'] ?? $p['username'] ?? null,
            'username' => $p['username'] ?? null,
            'picture_url' => $p['profile_pic'] ?? null,
            'extra' => [
                'follower_count' => $p['follower_count'] ?? null,
                'follows_business' => $p['is_user_follow_business'] ?? null,
                'verified' => $p['is_verified_user'] ?? null,
            ],
        ];
    }

    public function replyToComment(ChannelCredentials $cred, string $commentId, string $text): string
    {
        $message = TextSplitter::split($text, ['chars' => 2200])[0] ?? null;
        if ($message === null) {
            self::invalid('Reply text is empty');
        }
        $r = $this->graph->post('/'.$commentId.'/replies', $this->opts($cred, ['form' => ['message' => $message]]));
        if (empty($r['id'])) {
            throw MetaApiException::of(MetaErrorKind::Unknown, 'Instagram did not return a reply id');
        }

        return (string) $r['id'];
    }

    public function hideComment(ChannelCredentials $cred, string $commentId, bool $hidden): void
    {
        $this->graph->post('/'.$commentId, $this->opts($cred, ['query' => ['hide' => $hidden]]));
    }

    /**
     * Media details for comment context.
     *
     * @return array{caption: ?string, permalink: ?string, thumbnail_url: ?string}
     */
    public function fetchMedia(ChannelCredentials $cred, string $mediaId): array
    {
        $m = $this->graph->get('/'.$mediaId, $this->opts($cred, ['query' => ['fields' => 'caption,permalink,media_url,thumbnail_url,media_type']]));

        return [
            'caption' => $m['caption'] ?? null,
            'permalink' => $m['permalink'] ?? null,
            'thumbnail_url' => $m['thumbnail_url'] ?? $m['media_url'] ?? null,
        ];
    }
}
