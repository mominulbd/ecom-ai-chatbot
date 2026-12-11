<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\TutorialStatus;
use App\Enums\VideoProvider;

/**
 * Bangla setup video tutorial (platform content).
 */
class Tutorial extends BaseModel
{
    protected function casts(): array
    {
        return [
            'video_provider' => VideoProvider::class,
            'status' => TutorialStatus::class,
            'duration_sec' => 'integer',
            'position' => 'integer',
            'is_new_until' => 'datetime',
        ];
    }
}
