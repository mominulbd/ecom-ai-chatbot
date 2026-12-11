<?php

declare(strict_types=1);

namespace App\Services\Ai\Engine;

/**
 * Post-generation verifier (research/09 §4.4): every price / stock number in a reply must come from this turn's
 * tool results (or echo a number the customer wrote). Also blocks prompt leaks, unknown URLs and prices in public
 * comment replies when the workspace hides them.
 *
 * Tool outputs are walked recursively: keys ending in `_minor` / `Minor` are money in poisha (those that also
 * mention deliver/charge are delivery charges); keys mentioning stock/available/quantity/qty are stock counts.
 */
final class ReplyVerifier
{
    private const NUM = '(\d+(?:\.\d{1,2})?)';

    private const QTY_UNIT = '(?:টি|টা|খানা|পিস|pcs?|pieces?|ta|ti|units?)';

    /**
     * @param  list<mixed>  $toolOutputs  raw (poisha) outputs of the tools called this turn
     * @param  list<string>  $customerTexts
     * @param  list<string>  $allowedUrls
     * @return array{passed: bool, issues: list<string>, amounts_minor: list<int>, stock_claims: list<int>}
     */
    public static function verify(
        string $reply,
        array $toolOutputs,
        array $customerTexts = [],
        ?string $channel = null,
        bool $hidePricesInComments = false,
        ?string $canary = null,
        array $allowedUrls = [],
    ): array {
        $issues = [];
        if (trim($reply) === '') {
            $issues[] = 'empty_reply';
        }

        $facts = self::collectFacts($toolOutputs);
        $amounts = self::extractMoneyAmounts($reply);
        $stock = self::extractStockClaims($reply);

        if ($amounts !== [] && $channel === 'fb_comments' && $hidePricesInComments) {
            $issues[] = 'price_in_public_comment';
        }

        if ($amounts !== []) {
            $allowed = self::allowedAmounts($facts, $customerTexts);
            if ($facts['money'] === []) {
                $unbacked = array_values(array_filter($amounts, fn (int $a): bool => ! self::matchesAllowed($a, $allowed)));
                if ($unbacked !== []) {
                    $issues[] = 'price_without_tool_data:'.implode(',', array_map(self::formatTaka(...), $unbacked));
                }
            } else {
                foreach ($amounts as $a) {
                    if (! self::matchesAllowed($a, $allowed)) {
                        $issues[] = 'unverified_price:'.self::formatTaka($a);
                    }
                }
            }
        }

        foreach ($stock as $s) {
            if (! in_array($s, $facts['stock'], true)) {
                $issues[] = 'unverified_stock:'.$s;
            }
        }

        if ($canary !== null && $canary !== '' && str_contains($reply, $canary)) {
            $issues[] = 'prompt_leak';
        }

        if (preg_match_all('/\bhttps?:\/\/[^\s<>"\')\]]+/iu', $reply, $m) > 0) {
            $haystack = implode("\n", [...$facts['strings'], ...$allowedUrls]);
            foreach ($m[0] as $url) {
                $clean = (string) preg_replace('/[.,!?।]+$/u', '', $url);
                if (! str_contains($haystack, $clean)) {
                    $host = parse_url($clean, PHP_URL_HOST) ?: $clean;
                    $issues[] = 'unknown_url:'.$host;
                }
            }
        }

        $issues = array_values(array_unique($issues));

        return ['passed' => $issues === [], 'issues' => $issues, 'amounts_minor' => $amounts, 'stock_claims' => $stock];
    }

    /** Bangla digits -> Latin, and drop thousands separators ("১,২৫,০০০" -> "125000"). */
    public static function normalizeNumerals(string $text): string
    {
        $text = strtr($text, ['০' => '0', '১' => '1', '২' => '2', '৩' => '3', '৪' => '4', '৫' => '5', '৬' => '6', '৭' => '7', '৮' => '8', '৯' => '9']);

        return (string) preg_replace('/(\d)[,٬](?=\d)/u', '$1', $text);
    }

    /**
     * Money amounts (poisha) mentioned with a currency marker (৳, Tk, taka, টাকা, BDT, /-).
     *
     * @return list<int>
     */
    public static function extractMoneyAmounts(string $text): array
    {
        $t = self::normalizeNumerals($text);
        $patterns = [
            '/(?:৳|\btk\.?|\btaka\b|\bbdt\b|\brs\.?)\s*'.self::NUM.'/iu',
            '/'.self::NUM.'\s*(?:৳|tk\b\.?|taka\w*|টাকা[\x{0980}-\x{09FF}]*|bdt\b|\/-|\/=)/iu',
        ];

        $seen = [];
        foreach ($patterns as $re) {
            if (preg_match_all($re, $t, $matches, PREG_OFFSET_CAPTURE) > 0) {
                foreach ($matches[1] as [$value, $offset]) {
                    $seen[$offset] = (int) round((float) $value * 100);
                }
            }
        }

        return array_values($seen);
    }

    /**
     * Stock quantities claimed ("৫টি স্টকে আছে", "only 3 left", "stock e 2 ta ache").
     *
     * @return list<int>
     */
    public static function extractStockClaims(string $text): array
    {
        $t = self::normalizeNumerals($text);
        $q = self::QTY_UNIT;
        $patterns = [
            "/(\d+)\s*{$q}?\s*(?:ই\s*)?(?:স্টকে|স্টক|stock\s*e\b|in\s+stock|left|বাকি|baki)/iu",
            '/(?:স্টকে|stock\s*e\b|in\s+stock|stock\s*[:=-])\s*(?:আছে|ache|ase|only|মাত্র|matro|:)?\s*(\d+)/iu',
            "/(?:only|মাত্র|matro|shudhu|sudhu|শুধু)\s*(\d+)\s*{$q}\s*(?:আছে|ache|ase|available|left|বাকি|baki)/iu",
            '/(\d+)\s*(?:পিস|pcs?|pieces?|units?)\s*(?:আছে|ache|ase|available)/iu',
        ];

        $out = [];
        foreach ($patterns as $re) {
            if (preg_match_all($re, $t, $matches, PREG_OFFSET_CAPTURE) > 0) {
                foreach ($matches[1] as [$value, $offset]) {
                    $out[$offset] = (int) $value;
                }
            }
        }
        ksort($out);

        return array_values($out);
    }

    /**
     * @param  list<mixed>  $outputs
     * @return array{money: list<int>, delivery: list<int>, stock: list<int>, strings: list<string>}
     */
    public static function collectFacts(array $outputs): array
    {
        $facts = ['money' => [], 'delivery' => [], 'stock' => [], 'strings' => []];

        $walk = function (mixed $v, string $key, int $depth) use (&$walk, &$facts): void {
            if ($depth > 8 || $v === null) {
                return;
            }
            if (is_int($v) || is_float($v)) {
                if (preg_match('/(Minor|_minor)$/', $key) === 1) {
                    $facts['money'][] = (int) round($v);
                    if (preg_match('/deliver|charge/i', $key) === 1) {
                        $facts['delivery'][] = (int) round($v);
                    }
                } elseif (preg_match('/stock|available|quantity|qty/i', $key) === 1) {
                    $facts['stock'][] = (int) round($v);
                }

                return;
            }
            if (is_string($v)) {
                $facts['strings'][] = $v;

                return;
            }
            if (is_array($v)) {
                foreach ($v as $k => $child) {
                    $walk($child, is_int($k) ? $key : (string) $k, $depth + 1);
                }
            }
        };

        foreach ($outputs as $o) {
            $walk($o, '', 0);
        }

        $facts['money'] = array_values(array_unique($facts['money']));
        $facts['delivery'] = array_values(array_unique($facts['delivery']));
        $facts['stock'] = array_values(array_unique($facts['stock']));

        return $facts;
    }

    /**
     * Amounts the reply may state: tool values, k x price (k <= 10), pairwise sums/differences, k x price + delivery,
     * and numbers the customer wrote.
     *
     * @param  array{money: list<int>, delivery: list<int>, stock: list<int>, strings: list<string>}  $facts
     * @param  list<string>  $customerTexts
     * @return array<int, true>
     */
    private static function allowedAmounts(array $facts, array $customerTexts): array
    {
        $base = array_values(array_filter($facts['money'], fn (int $m): bool => $m > 0));
        $allowed = [0 => true];

        foreach ($base as $b) {
            for ($k = 1; $k <= 10; $k++) {
                $allowed[$b * $k] = true;
            }
        }
        $n = count($base);
        for ($i = 0; $i < $n; $i++) {
            for ($j = $i + 1; $j < $n; $j++) {
                $allowed[$base[$i] + $base[$j]] = true;
                $allowed[abs($base[$i] - $base[$j])] = true;
            }
        }
        foreach ($facts['delivery'] as $d) {
            foreach ($base as $b) {
                for ($k = 1; $k <= 10; $k++) {
                    $allowed[$b * $k + $d] = true;
                }
            }
        }
        foreach ($customerTexts as $t) {
            foreach (self::extractMoneyAmounts($t) as $m) {
                $allowed[$m] = true;
            }
            if (preg_match_all('/\d+(?:\.\d{1,2})?/', self::normalizeNumerals($t), $m) > 0) {
                foreach ($m[0] as $num) {
                    $allowed[(int) round((float) $num * 100)] = true;
                }
            }
        }

        return $allowed;
    }

    /**
     * @param  array<int, true>  $allowed
     */
    private static function matchesAllowed(int $amount, array $allowed): bool
    {
        if (isset($allowed[$amount])) {
            return true;
        }
        // Tolerate rounding to whole taka (৳1,250.50 said as ৳1,250 / ৳1,251).
        foreach (array_keys($allowed) as $a) {
            if (abs($a - $amount) < 100) {
                return true;
            }
        }

        return false;
    }

    private static function formatTaka(int $minor): string
    {
        $taka = $minor / 100;

        return '৳'.(fmod($taka, 1.0) === 0.0 ? (string) (int) $taka : number_format($taka, 2, '.', ''));
    }
}
