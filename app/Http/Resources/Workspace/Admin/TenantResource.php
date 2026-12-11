<?php

declare(strict_types=1);

namespace App\Http\Resources\Workspace\Admin;

use App\Models\Workspace;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A tenant row in the admin console. Aggregates (`members_count`, `channel_types`, `ai_replies_30d`,
 * `health`, `overrides_count`) are attached by the tenants query; plan/status are read-only here
 * (plan changes belong to the billing module).
 *
 * @mixin Workspace
 */
class TenantResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'slug' => $this->slug,
            'logo_url' => $this->logo_url,
            'business_type' => $this->business_type,
            'phone' => $this->phone,
            'plan' => $this->plan,
            'status' => $this->status->value,
            'suspended_reason' => $this->suspended_reason,
            'default_locale' => $this->default_locale,
            'timezone' => $this->timezone,
            'owner' => $this->whenLoaded('owner', fn () => $this->owner === null ? null : [
                'id' => $this->owner->id,
                'name' => $this->owner->name,
                'email' => $this->owner->email,
            ]),
            'members_count' => $this->whenHas('members_count'),
            'channel_types' => $this->whenHas('channel_types', fn (mixed $types) => array_values(array_filter(explode(',', (string) $types)))),
            'channels_count' => $this->whenHas('channels_count'),
            'broken_channels' => $this->whenHas('broken_channels'),
            'ai_replies_30d' => $this->whenHas('ai_replies_30d', fn (mixed $replies) => (int) $replies),
            'ai_cost_usd_micros_30d' => $this->whenHas('ai_cost_30d', fn (mixed $cost) => (int) $cost),
            'overrides_count' => $this->whenHas('overrides_count'),
            'health' => $this->whenHas('channels_count', fn () => self::health((int) $this->channels_count, (int) ($this->broken_channels ?? 0), (int) ($this->at_risk_channels ?? 0))),
            'last_active_at' => $this->last_active_at?->toIso8601String(),
            'onboarded_at' => $this->onboarded_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }

    /** healthy | at_risk | broken | unknown (no channels). */
    public static function health(int $channels, int $broken, int $atRisk = 0): string
    {
        return match (true) {
            $channels === 0 => 'unknown',
            $broken > 0 => 'broken',
            $atRisk > 0 => 'at_risk',
            default => 'healthy',
        };
    }
}
