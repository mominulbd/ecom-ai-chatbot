<?php

declare(strict_types=1);

namespace App\Models;

use App\Casts\Vector;
use App\Enums\KnowledgeSourceType;
use App\Models\Concerns\BelongsToWorkspace;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * RAG chunk with a pgvector(1536) embedding.
 */
class KnowledgeChunk extends BaseModel
{
    use BelongsToWorkspace;

    public const UPDATED_AT = null;

    /** @var list<string> */
    protected $hidden = ['embedding'];

    /** @var array<string, mixed> */
    protected $attributes = [
        'metadata' => '{}',
    ];

    protected function casts(): array
    {
        return [
            'source_type' => KnowledgeSourceType::class,
            'metadata' => 'array',
            'embedding' => Vector::class,
            'chunk_index' => 'integer',
            'token_count' => 'integer',
        ];
    }

    /**
     * @return BelongsTo<KnowledgeItem, $this>
     */
    public function item(): BelongsTo
    {
        return $this->belongsTo(KnowledgeItem::class, 'item_id');
    }

    /**
     * @return BelongsTo<KnowledgeDocument, $this>
     */
    public function document(): BelongsTo
    {
        return $this->belongsTo(KnowledgeDocument::class, 'document_id');
    }
}
