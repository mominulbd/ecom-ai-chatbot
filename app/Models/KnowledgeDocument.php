<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\KnowledgeDocStatus;
use App\Models\Concerns\BelongsToWorkspace;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Uploaded knowledge document (PDF ...), chunked into knowledge_chunks.
 */
class KnowledgeDocument extends BaseModel
{
    use BelongsToWorkspace;

    /**
     * Mirrors the column defaults so a freshly created model has them before it is re-read.
     *
     * @var array<string, mixed>
     */
    protected $attributes = [
        'status' => 'uploaded',
    ];

    protected function casts(): array
    {
        return [
            'status' => KnowledgeDocStatus::class,
            'size_bytes' => 'integer',
            'page_count' => 'integer',
            'chunk_count' => 'integer',
        ];
    }

    /**
     * @return BelongsTo<MediaAsset, $this>
     */
    public function mediaAsset(): BelongsTo
    {
        return $this->belongsTo(MediaAsset::class);
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /**
     * @return HasMany<KnowledgeChunk, $this>
     */
    public function chunks(): HasMany
    {
        return $this->hasMany(KnowledgeChunk::class, 'document_id');
    }
}
