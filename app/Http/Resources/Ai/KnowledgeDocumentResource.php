<?php

declare(strict_types=1);

namespace App\Http\Resources\Ai;

use App\Models\KnowledgeDocument;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Uploaded knowledge document. status: uploaded | processing | ready | failed (`error` explains a failure).
 *
 * @mixin KnowledgeDocument
 */
class KnowledgeDocumentResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => (string) $this->id,
            'title' => (string) $this->title,
            'file_name' => (string) $this->file_name,
            'mime_type' => (string) $this->mime_type,
            'size_bytes' => (int) $this->size_bytes,
            'page_count' => $this->page_count,
            'chunk_count' => (int) $this->chunk_count,
            'status' => $this->status->value,
            'error' => $this->error,
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
