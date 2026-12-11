<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\PlaybookKey;
use App\Models\Concerns\BelongsToWorkspace;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Playbook execution (dedupe + stats).
 */
class PlaybookRun extends BaseModel
{
    use BelongsToWorkspace;

    public const UPDATED_AT = null;

    protected function casts(): array
    {
        return [
            'playbook_key' => PlaybookKey::class,
            'finished_at' => 'datetime',
        ];
    }

    /**
     * @return BelongsTo<Conversation, $this>
     */
    public function conversation(): BelongsTo
    {
        return $this->belongsTo(Conversation::class);
    }

    /**
     * @return BelongsTo<Comment, $this>
     */
    public function comment(): BelongsTo
    {
        return $this->belongsTo(Comment::class);
    }
}
