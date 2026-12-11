<?php

declare(strict_types=1);

namespace App\Support;

/**
 * Bangla <-> Latin digit conversion. Technical ids (order numbers, SKUs, page ids) stay Latin.
 */
final class BanglaDigits
{
    private const array BN = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

    private const array EN = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

    /** "1,250" -> "১,২৫০" */
    public static function toBangla(string|int|float $value): string
    {
        return str_replace(self::EN, self::BN, (string) $value);
    }

    /** "০১৭১২" -> "01712" */
    public static function toLatin(string $value): string
    {
        return str_replace(self::BN, self::EN, $value);
    }

    /**
     * Localize digits for a UI locale: bn -> Bangla digits, anything else -> Latin.
     */
    public static function localize(string|int|float $value, ?string $locale = null): string
    {
        $locale ??= app()->getLocale();

        return $locale === 'bn' ? self::toBangla($value) : self::toLatin((string) $value);
    }
}
