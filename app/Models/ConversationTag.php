<?php

declare(strict_types=1);

namespace App\Models;

use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Database\Eloquent\Relations\Pivot;

/**
 * conversation_tag pivot. `workspace_id` is filled from the parent model (or the current workspace).
 *
 * @property string $workspace_id
 * @property string $conversation_id
 * @property string $tag_id
 */
class ConversationTag extends Pivot
{
    protected $table = 'conversation_tag';

    public $timestamps = false;

    protected static function booted(): void
    {
        static::creating(static function (self $pivot): void {
            if (blank($pivot->workspace_id)) {
                // Only written through Conversation::tags() / Tag::conversations(), so the parent is always set.
                $pivot->workspace_id = $pivot->pivotParent->getAttribute('workspace_id') ?? CurrentWorkspace::id();
            }
        });
    }
}
