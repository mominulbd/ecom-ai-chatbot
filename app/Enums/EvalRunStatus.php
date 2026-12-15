<?php

declare(strict_types=1);

namespace App\Enums;

use App\Enums\Concerns\EnumHelpers;

/**
 * Lifecycle of an eval run (admin console · Eval sets & model runs).
 */
enum EvalRunStatus: string
{
    use EnumHelpers;

    case Queued = 'queued';
    case Running = 'running';
    case Completed = 'completed';
    case Failed = 'failed';

    public function isActive(): bool
    {
        return $this === self::Queued || $this === self::Running;
    }
}
