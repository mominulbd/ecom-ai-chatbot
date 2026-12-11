<?php

declare(strict_types=1);

namespace App\Http\Resources\TikTok;

use App\Enums\ChannelStatus;
use App\Models\Channel;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * TikTok connection + approval state for one workspace (GetTikTokStatus).
 *
 * - `approvals.comments` / `approvals.dm`: not_applied | pending | approved (our developer app's TikTok reviews).
 * - `dm_enabled` = TikTok approved Business Messaging AND the workspace flag `tiktok_dm` is on.
 * - `channel` is null when no TikTok account was ever connected. Tokens are never exposed.
 *
 * @property array{configured: bool, comments_status: string, dm_review_status: string, dm_flag: bool, dm_enabled: bool, channel: ?Channel, last_comment_at: ?string, comments_today: int} $resource
 */
class TikTokStatusResource extends JsonResource
{
    /** Scopes the comment features need. */
    public const array COMMENT_SCOPES = ['video.list', 'comment.list', 'comment.list.manage'];

    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $s = $this->resource;
        /** @var Channel|null $c */
        $c = $s['channel'];
        $settings = (array) ($c->settings ?? []);
        $scopes = array_values((array) ($c->scopes ?? []));

        return [
            'configured' => $s['configured'],
            'approvals' => [
                'comments' => $s['comments_status'],
                'dm' => $s['dm_review_status'],
            ],
            'dm_flag' => $s['dm_flag'],
            'dm_enabled' => $s['dm_enabled'],
            'comment_to_dm_available' => false,
            'channel' => $c === null ? null : [
                'id' => (string) $c->id,
                'name' => $c->name,
                'username' => $c->username,
                'picture_url' => $c->picture_url,
                'status' => $c->disconnected_at !== null ? ChannelStatus::Disconnected->value : $c->status->value,
                'is_live' => $c->isLive(),
                'ai_enabled' => (bool) $c->ai_enabled,
                'webhook_subscribed' => (bool) $c->webhook_subscribed,
                'scopes' => $scopes,
                'missing_scopes' => $scopes === [] ? [] : array_values(array_diff(self::COMMENT_SCOPES, $scopes)),
                'connected_at' => $c->connected_at->toIso8601String(),
                'token_expires_at' => $c->token_expires_at?->toIso8601String(),
                'refresh_token_expires_at' => $c->refresh_token_expires_at?->toIso8601String(),
                'last_event_at' => $c->last_event_at?->toIso8601String(),
                'last_error' => $c->last_error,
                'last_comment_at' => $s['last_comment_at'],
                'comments_today' => $s['comments_today'],
                'settings' => [
                    'comment_reply_mode' => (string) ($settings['comment_reply_mode'] ?? 'draft'),
                    'notify_dm_available' => (bool) ($settings['notify_dm_available'] ?? true),
                ],
            ],
        ];
    }
}
