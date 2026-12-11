<?php

declare(strict_types=1);

namespace App\Http\Resources\Channels;

use App\Models\Channel;
use App\Services\Channels\ChannelHealth;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A connected channel (Messenger / FB comments / Instagram / WhatsApp). Tokens are never serialized.
 *
 * `health.state` is healthy | warning | broken | disconnected; `health.checks` lists the individual
 * checks shown as chips ({key, status: ok|warn|fail, value?}).
 *
 * @mixin Channel
 */
class ChannelResource extends JsonResource
{
    /** Settings keys that are safe to expose (no ids of other apps, no secrets). */
    private const array PUBLIC_SETTINGS = [
        'display_phone_number', 'verified_name', 'quality_rating', 'messaging_tier', 'name_status', 'coexistence',
        'history_sync', 'page_category', 'comments_enabled', 'messaging_enabled', 'account_type', 'human_agent_tag',
    ];

    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $settings = (array) ($this->settings ?? []);

        return [
            'id' => (string) $this->id,
            'type' => $this->type->value,
            'status' => $this->status->value,
            'name' => $this->name,
            'external_id' => $this->external_id,
            'external_parent_id' => $this->external_parent_id,
            'username' => $this->username,
            'picture_url' => $this->picture_url,
            'ai_enabled' => (bool) $this->ai_enabled,
            'webhook_subscribed' => (bool) $this->webhook_subscribed,
            'health' => ChannelHealth::summary($this->resource),
            'settings' => (object) array_intersect_key($settings, array_flip(self::PUBLIC_SETTINGS)),
            'scopes' => array_values((array) ($this->scopes ?? [])),
            'token_expires_at' => $this->token_expires_at?->toIso8601String(),
            'last_event_at' => $this->last_event_at?->toIso8601String(),
            'last_error' => $this->last_error,
            'last_error_at' => $this->last_error_at?->toIso8601String(),
            'connected_by' => $this->whenLoaded('connectedBy', fn () => $this->connectedBy ? ['id' => (string) $this->connectedBy->id, 'name' => $this->connectedBy->name] : null),
            'connected_at' => $this->connected_at->toIso8601String(),
            'disconnected_at' => $this->disconnected_at?->toIso8601String(),
            'stats' => $this->when(isset($this->resource->stats), fn () => $this->resource->stats),
        ];
    }
}
