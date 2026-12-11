<?php

declare(strict_types=1);

namespace App\Http\Resources\TikTok;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * One owned TikTok video (Accounts API /business/video/list/), fetched live.
 *
 * @property array{id: string, caption: ?string, thumbnail_url: ?string, share_url: ?string, created_at: ?string, comments: ?int, likes: ?int, views: ?int} $resource
 */
class TikTokVideoResource extends JsonResource
{
    /**
     * @return array{id: string, caption: ?string, thumbnail_url: ?string, share_url: ?string, created_at: ?string, comments: ?int, likes: ?int, views: ?int}
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => (string) $this->resource['id'],
            'caption' => $this->resource['caption'],
            'thumbnail_url' => $this->resource['thumbnail_url'],
            'share_url' => $this->resource['share_url'],
            'created_at' => $this->resource['created_at'],
            'comments' => $this->resource['comments'],
            'likes' => $this->resource['likes'],
            'views' => $this->resource['views'],
        ];
    }
}
