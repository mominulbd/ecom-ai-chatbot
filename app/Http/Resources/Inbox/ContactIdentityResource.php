<?php

declare(strict_types=1);

namespace App\Http\Resources\Inbox;

use App\Models\ContactIdentity;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A contact's identity on one channel (PSID / IGSID / wa_id).
 *
 * @mixin ContactIdentity
 */
class ContactIdentityResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => (string) $this->id,
            'channel_type' => $this->channel_type->value,
            'channel_id' => (string) $this->channel_id,
            'channel_name' => $this->whenLoaded('channel', fn () => $this->channel?->name),
            'external_user_id' => $this->external_user_id,
            'username' => $this->username,
            'last_inbound_at' => $this->last_inbound_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
