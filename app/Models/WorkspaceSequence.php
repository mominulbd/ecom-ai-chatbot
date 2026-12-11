<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToWorkspace;

/**
 * Per-workspace counter (use Workspace::nextSequence()).
 */
class WorkspaceSequence extends BaseModel
{
    use BelongsToWorkspace;

    public $timestamps = false;

    protected function casts(): array
    {
        return [
            'value' => 'integer',
        ];
    }
}
