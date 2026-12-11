<?php

declare(strict_types=1);

namespace App\Enums\Concerns;

/**
 * Shared helpers for string-backed enums.
 *
 * @mixin \BackedEnum
 */
trait EnumHelpers
{
    /**
     * @return list<string>
     */
    public static function values(): array
    {
        return array_map(static fn (self $case): string => $case->value, self::cases());
    }

    /**
     * Validation rule fragment: "in:a,b,c".
     */
    public static function rule(): string
    {
        return 'in:'.implode(',', self::values());
    }
}
