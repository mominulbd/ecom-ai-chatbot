<?php

declare(strict_types=1);

namespace App\Http\Resources\Workspace\Admin;

use App\Enums\ChannelStatus;
use App\Models\Channel;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * One channel connection in the cross-tenant channel health console. Never exposes the access token.
 * `failed_24h` / `sent_24h` are attached by the query.
 *
 * @mixin Channel
 */
class ChannelHealthResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $sent = (int) ($this->sent_24h ?? 0);
        $failed = (int) ($this->failed_24h ?? 0);

        return [
            'id' => $this->id,
            'type' => $this->type->value,
            'name' => $this->name,
            'external_id' => $this->external_id,
            'username' => $this->username,
            'status' => $this->status->value,
            'health' => self::health($this->resource, $sent, $failed),
            'token_status' => match (true) {
                $this->status === ChannelStatus::NeedsReauth => 'expired',
                $this->token_expires_at !== null && $this->token_expires_at->isPast() => 'expired',
                $this->token_expires_at !== null && $this->token_expires_at->lt(now()->addDays(7)) => 'expiring',
                default => 'valid',
            },
            'token_expires_at' => $this->token_expires_at?->toIso8601String(),
            'webhook_subscribed' => $this->webhook_subscribed,
            'last_event_at' => $this->last_event_at?->toIso8601String(),
            'last_error' => $this->last_error,
            'last_error_at' => $this->last_error_at?->toIso8601String(),
            'error_rate_24h' => $sent + $failed > 0 ? round($failed / ($sent + $failed) * 100, 1) : null,
            // Channel actions (admin console): parent id (WABA), live-check details, WhatsApp quality, last support nudge.
            'external_parent_id' => $this->external_parent_id,
            'issue' => $this->health['issue'] ?? null,
            'checked_at' => $this->health['checked_at'] ?? null,
            'checks' => array_values((array) ($this->health['checks'] ?? [])),
            'quality_rating' => $this->settings['quality_rating'] ?? null,
            'messaging_tier' => $this->settings['messaging_tier'] ?? null,
            'comments_enabled' => (bool) ($this->settings['comments_enabled'] ?? true),
            'last_notified_at' => $this->when(
                array_key_exists('last_notified_at', $this->resource->getAttributes()),
                fn () => $this->resource->getAttribute('last_notified_at') === null ? null
                    : Carbon::parse((string) $this->resource->getAttribute('last_notified_at'))->toIso8601String(),
            ),
            'workspace' => $this->whenLoaded('workspace', fn () => $this->workspace === null ? null : [
                'id' => $this->workspace->id,
                'name' => $this->workspace->name,
                'plan' => $this->workspace->plan,
            ]),
        ];
    }

    /** healthy | at_risk | broken */
    public static function health(Channel $channel, int $sent = 0, int $failed = 0): string
    {
        $rate = $sent + $failed > 0 ? $failed / ($sent + $failed) : 0;

        return match (true) {
            in_array($channel->status, [ChannelStatus::NeedsReauth, ChannelStatus::Error, ChannelStatus::Disconnected], true) => 'broken',
            $rate >= 0.05 => 'broken',
            ! $channel->webhook_subscribed, $rate >= 0.01,
            $channel->token_expires_at !== null && $channel->token_expires_at->lt(now()->addDays(7)) => 'at_risk',
            default => 'healthy',
        };
    }
}
