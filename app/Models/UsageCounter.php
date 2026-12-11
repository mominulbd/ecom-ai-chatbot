<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToWorkspace;

/**
 * Daily per-workspace counter (Asia/Dhaka day).
 */
class UsageCounter extends BaseModel
{
    use BelongsToWorkspace;

    public const CREATED_AT = null;

    protected function casts(): array
    {
        return [
            'day' => 'date',
            'value' => 'integer',
        ];
    }
}
