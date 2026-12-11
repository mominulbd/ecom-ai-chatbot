<?php

declare(strict_types=1);

namespace App\Support;

/**
 * Bangladesh mobile numbers. Canonical storage format is E.164: +8801XXXXXXXXX (operator digit 3-9).
 */
final class Phone
{
    /**
     * Normalize any common BD mobile spelling ("01712-345678", "+880 1712 345678", "8801712345678",
     * "1712345678", Bangla digits) to E.164. Returns null when it is not a valid BD mobile number.
     */
    public static function normalizeBd(?string $input): ?string
    {
        if ($input === null) {
            return null;
        }

        $digits = (string) preg_replace('/\D+/', '', BanglaDigits::toLatin($input));

        if (str_starts_with($digits, '00880')) {
            $digits = substr($digits, 2);
        }
        if (str_starts_with($digits, '880')) {
            $digits = substr($digits, 3);
        }
        if (strlen($digits) === 10 && $digits[0] === '1') {
            $digits = '0'.$digits;
        }

        if (! preg_match('/^01[3-9]\d{8}$/', $digits)) {
            return null;
        }

        return '+88'.$digits;
    }

    public static function isValidBd(?string $input): bool
    {
        return self::normalizeBd($input) !== null;
    }

    /**
     * Local display form "01712345678" (or null when invalid).
     */
    public static function toLocal(?string $input): ?string
    {
        $e164 = self::normalizeBd($input);

        return $e164 === null ? null : substr($e164, 3);
    }
}
