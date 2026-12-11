<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\PlaybookKey;
use App\Models\Concerns\BelongsToWorkspace;

/**
 * Automation playbook (welcome, comment→DM) with its config.
 */
class Playbook extends BaseModel
{
    use BelongsToWorkspace;

    /** @var array<string, mixed> */
    protected $attributes = [
        'config' => '{}',
    ];

    protected function casts(): array
    {
        return [
            'key' => PlaybookKey::class,
            'enabled' => 'boolean',
            'config' => 'array',
        ];
    }
}
