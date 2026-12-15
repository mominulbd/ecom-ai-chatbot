<?php

declare(strict_types=1);

namespace App\Enums\Platform;

use App\Enums\Concerns\EnumHelpers;

/** Health chip states for System health checks (Figma Admin / Health Chip). */
enum HealthStatus: string
{
    use EnumHelpers;

    case Healthy = 'healthy';
    case Degraded = 'degraded';
    case Broken = 'broken';
    case Unknown = 'unknown';

    /** The worse of two states (broken > degraded > unknown > healthy). */
    public function worst(self $other): self
    {
        return $this->rank() >= $other->rank() ? $this : $other;
    }

    public function rank(): int
    {
        return match ($this) {
            self::Healthy => 0,
            self::Unknown => 1,
            self::Degraded => 2,
            self::Broken => 3,
        };
    }
}
