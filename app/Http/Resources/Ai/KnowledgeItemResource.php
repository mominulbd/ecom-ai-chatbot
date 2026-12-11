<?php

declare(strict_types=1);

namespace App\Http\Resources\Ai;

use App\Models\KnowledgeItem;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Q&A knowledge item. embedding_status: pending | ready | failed.
 *
 * @mixin KnowledgeItem
 */
class KnowledgeItemResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => (string) $this->id,
            'question' => (string) $this->question,
            'answer' => (string) $this->answer,
            'tags' => array_values((array) ($this->tags ?? [])),
            'is_active' => (bool) $this->is_active,
            'embedding_status' => $this->embedding_status->value,
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
