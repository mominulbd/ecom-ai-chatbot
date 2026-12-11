<?php

declare(strict_types=1);

namespace App\Support;

/**
 * BDT money helpers. Amounts are integers in POISHA (1 BDT = 100 poisha), stored in `*_minor` columns.
 *
 *     Money::format(125000, 'bn')        // "৳১,২৫০"
 *     Money::format(12500050, 'en')      // "৳1,25,000.50"
 *     Money::parse('৳১,২৫০ টাকা')        // 125000
 *     Money::parse('1250.5 tk')          // 125050
 */
final class Money
{
    /**
     * Format poisha as taka with South Asian (lakh/crore) grouping. Fraction shown only when non-zero.
     */
    public static function format(int $minor, ?string $locale = null, bool $symbol = true): string
    {
        $negative = $minor < 0;
        $abs = abs($minor);
        $taka = intdiv($abs, 100);
        $poisha = $abs % 100;

        $body = self::groupLakh((string) $taka);
        if ($poisha !== 0) {
            $body .= '.'.str_pad((string) $poisha, 2, '0', STR_PAD_LEFT);
        }

        $body = BanglaDigits::localize($body, $locale);

        return ($negative ? '-' : '').($symbol ? '৳' : '').$body;
    }

    /**
     * Group an integer string in the lakh system: "12500000" -> "1,25,00,000".
     */
    public static function groupLakh(string $digits): string
    {
        if (strlen($digits) <= 3) {
            return $digits;
        }

        $last3 = substr($digits, -3);
        $rest = substr($digits, 0, -3);
        $rest = (string) preg_replace('/\B(?=(\d{2})+(?!\d))/', ',', $rest);

        return $rest.','.$last3;
    }

    /**
     * Parse user taka input (Bangla or Latin digits, commas, ৳ / tk / taka / bdt / টাকা) into poisha.
     * Returns null when the input is not a valid non-negative amount with at most 2 decimals.
     */
    public static function parse(string|int|float|null $input): ?int
    {
        if ($input === null) {
            return null;
        }

        if (is_int($input) || is_float($input)) {
            return is_finite((float) $input) && $input >= 0 ? (int) round($input * 100) : null;
        }

        $cleaned = BanglaDigits::toLatin($input);
        $cleaned = (string) preg_replace('/৳|টাকা|\btaka\b|\bbdt\b|\btk\b\.?/iu', '', $cleaned);
        $cleaned = (string) preg_replace('/[,\s\x{00A0}]/u', '', $cleaned);
        $cleaned = rtrim($cleaned, '.');

        if (! preg_match('/^\d+(\.\d{1,2})?$/', $cleaned)) {
            return null;
        }

        [$whole, $fraction] = array_pad(explode('.', $cleaned), 2, '');

        return (int) $whole * 100 + (int) str_pad($fraction, 2, '0');
    }

    /** Poisha -> taka as a float (display/analytics only, never for arithmetic). */
    public static function toTaka(int $minor): float
    {
        return $minor / 100;
    }
}
