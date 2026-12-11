<?php

declare(strict_types=1);

namespace App\Http\Resources\Ai;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * One knowledge search hit: {kind: knowledge_item|knowledge_chunk, id, source_title, content, score}.
 *
 * @property array<string, mixed> $resource
 */
class KnowledgeSearchResultResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'kind' => (string) $this->resource['kind'],
            'id' => (string) $this->resource['id'],
            'source_title' => (string) $this->resource['source_title'],
            'content' => (string) $this->resource['content'],
            'score' => (float) $this->resource['score'],
        ];
    }
}
