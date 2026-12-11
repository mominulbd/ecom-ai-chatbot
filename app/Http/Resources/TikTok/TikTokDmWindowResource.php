<?php

declare(strict_types=1);

namespace App\Http\Resources\TikTok;

use App\Services\TikTok\TikTokDmWindow;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * TikTok DM sending budget for a conversation: `state` open (unlimited, customer replied within 48 h) | limited
 * (first message: `remaining` of 10 within 48 h) | after_window (`remaining` of 3 after 48 h of silence) | closed.
 * `blocked_code` is WINDOW_CLOSED or TIKTOK_DM_LIMIT_REACHED when nothing can be sent.
 *
 * @property TikTokDmWindow $resource
 */
class TikTokDmWindowResource extends JsonResource
{
    /**
     * @return array{state: string, remaining: ?int, last_customer_message_at: ?string, window_ends_at: ?string, can_send: bool, blocked_code: ?string}
     */
    public function toArray(Request $request): array
    {
        return $this->resource->toArray();
    }
}
