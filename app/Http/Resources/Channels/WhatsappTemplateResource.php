<?php

declare(strict_types=1);

namespace App\Http\Resources\Channels;

use App\Models\WhatsappTemplate;
use App\Services\Meta\WhatsappTemplates;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * WhatsApp message template with review status, quality and the values a send needs (`variables`).
 *
 * @mixin WhatsappTemplate
 */
class WhatsappTemplateResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $components = (array) ($this->components ?? []);

        return [
            'id' => (string) $this->id,
            'channel_id' => (string) $this->channel_id,
            'meta_template_id' => $this->meta_template_id,
            'name' => $this->name,
            'language' => $this->language,
            'category' => $this->category->value,
            'status' => $this->status->value,
            'rejected_reason' => $this->rejected_reason,
            'quality_rating' => $this->quality_rating,
            'components' => $components,
            'preview_text' => WhatsappTemplates::renderText($components, ['body' => (array) ($components['body']['examples'] ?? [])]),
            'variables' => WhatsappTemplates::variableCounts($components),
            'sendable' => $this->status->value === 'APPROVED' && empty($components['unsupported']),
            'created_by' => $this->whenLoaded('creator', fn () => $this->creator ? ['id' => (string) $this->creator->id, 'name' => $this->creator->name] : null),
            'status_updated_at' => $this->status_updated_at?->toIso8601String(),
            'last_synced_at' => $this->last_synced_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
