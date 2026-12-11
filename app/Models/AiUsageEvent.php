<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One row per AI call (text, structured, embed, transcribe). Written by App\Services\Ai\AiGateway. workspace_id may be null (platform calls).
 */
class AiUsageEvent extends BaseModel
{
    public const UPDATED_AT = null;

    protected function casts(): array
    {
        return [
            'input_tokens' => 'integer',
            'output_tokens' => 'integer',
            'cached_input_tokens' => 'integer',
            'audio_seconds' => 'integer',
            'cost_usd_micros' => 'integer',
            'latency_ms' => 'integer',
            'success' => 'boolean',
            'is_reply' => 'boolean',
        ];
    }

    /**
     * @return BelongsTo<Workspace, $this>
     */
    public function workspace(): BelongsTo
    {
        return $this->belongsTo(Workspace::class);
    }

    /**
     * @param  Builder<self>  $query
     * @return Builder<self>
     */
    public function scopeForWorkspace(Builder $query, Workspace|string $workspace): Builder
    {
        return $query->where('workspace_id', $workspace instanceof Workspace ? $workspace->getKey() : $workspace);
    }
}
