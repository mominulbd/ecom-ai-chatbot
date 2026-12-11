<?php

declare(strict_types=1);

namespace App\Http\Resources\Inbox;

use App\Enums\ChannelType;
use App\Models\Contact;
use App\Support\Money;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * CRM contact (customer). Aggregates (`orders_count`, `returned_count`, `total_spent_minor`) are present when the
 * query added them (App\Actions\Inbox\ContactQuery::withStats). `profile` holds `lead_stage` and `custom_fields`.
 *
 * @mixin Contact
 */
class ContactResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $profile = $this->profile;
        $spent = isset($this->total_spent_minor) ? (int) $this->total_spent_minor : null;
        $delivered = isset($this->delivered_count) ? (int) $this->delivered_count : null;
        $returned = isset($this->returned_count) ? (int) $this->returned_count : null;
        $decided = ($delivered ?? 0) + ($returned ?? 0);

        return [
            'id' => (string) $this->id,
            'name' => $this->display_name,
            'avatar_url' => $this->avatar_url,
            'phone' => $this->phone,
            'email' => $this->email,
            'address' => $this->address,
            'district' => $this->district,
            'area' => $this->area,
            'notes' => $this->notes,
            'locale' => $this->locale,
            'lead_stage' => $profile['lead_stage'] ?? null,
            'custom_fields' => (object) ($profile['custom_fields'] ?? []),
            'channels' => $this->whenLoaded('identities', fn () => $this->identities
                ->map(fn ($i) => $i->channel_type->value)
                ->filter(fn ($t) => $t !== ChannelType::FbComments->value)
                ->unique()->values()->all()),
            'identities' => $this->whenLoaded('identities', fn () => ContactIdentityResource::collection($this->identities)->resolve()),
            'tags' => $this->whenLoaded('tags', fn () => TagResource::collection($this->tags)->resolve()),
            'orders_count' => $this->when(isset($this->orders_count), fn () => (int) $this->orders_count),
            'returned_count' => $this->when($returned !== null, $returned),
            'delivery_success_rate' => $this->when($delivered !== null, $decided > 0 ? round(($delivered ?? 0) / $decided, 3) : null),
            'total_spent_minor' => $this->when($spent !== null, $spent),
            'total_spent_formatted' => $this->when($spent !== null, fn () => Money::format((int) $spent, app()->getLocale())),
            'last_seen_at' => $this->last_seen_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
