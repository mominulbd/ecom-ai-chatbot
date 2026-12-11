<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\EmbeddingStatus;
use App\Models\Concerns\BelongsToWorkspace;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Q&A knowledge entry (1 chunk each).
 */
class KnowledgeItem extends BaseModel
{
    use BelongsToWorkspace;

    /** @var array<string, mixed> */
    protected $attributes = [
        'embedding_status' => 'pending',
        'tags' => '[]',
    ];

    protected function casts(): array
    {
        return [
            'tags' => 'array',
            'is_active' => 'boolean',
            'embedding_status' => EmbeddingStatus::class,
        ];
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
        return $this->hasMany(KnowledgeChunk::class, 'item_id');
    }
}
