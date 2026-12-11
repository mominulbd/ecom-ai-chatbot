<?php

declare(strict_types=1);

namespace App\Services\Meta;

use App\Enums\ChannelType;

/**
 * Channel text limits and splitting (legacy format.ts). Long replies are split on natural boundaries
 * (paragraph > line > sentence incl. Bangla dari "।" > word) and never inside a grapheme.
 */
final class TextSplitter
{
    /** Instagram counts UTF-8 bytes (a Bangla letter is 3 bytes); the others count characters. */
    public const array LIMITS = [
        'messenger' => ['chars' => 2000],
        'instagram' => ['bytes' => 1000],
        'whatsapp' => ['chars' => 4096],
        'fb_comments' => ['chars' => 8000],
    ];

    private const array SEPARATORS = ['/\n{2,}/u', '/\n/u', '/(?<=[.!?।॥])\s+/u', '/\s+/u'];

    /**
     * @param  array{chars?: int, bytes?: int}  $limit
     */
    public static function fits(string $s, array $limit): bool
    {
        if (isset($limit['bytes']) && strlen($s) > $limit['bytes']) {
            return false;
        }

        return ! (isset($limit['chars']) && mb_strlen($s) > $limit['chars']);
    }

    /**
     * @return array{chars?: int, bytes?: int}
     */
    public static function limitFor(ChannelType|string $type): array
    {
        $key = $type instanceof ChannelType ? $type->value : $type;

        return self::LIMITS[$key] ?? ['chars' => 2000];
    }

    /**
     * @param  array{chars?: int, bytes?: int}  $limit
     * @return list<string>
     */
    public static function split(string $text, array $limit): array
    {
        $trimmed = trim($text);
        if ($trimmed === '') {
            return [];
        }

        return array_values(array_filter(array_map('trim', self::splitBy($trimmed, $limit, 0)), static fn ($c) => $c !== ''));
    }

    /**
     * @param  array{chars?: int, bytes?: int}  $limit
     */
    public static function truncate(string $text, array $limit, string $ellipsis = '…'): string
    {
        if (self::fits($text, $limit)) {
            return $text;
        }
        $out = '';
        foreach (self::graphemes($text) as $g) {
            if (! self::fits($out.$g.$ellipsis, $limit)) {
                break;
            }
            $out .= $g;
        }

        return rtrim($out).$ellipsis;
    }

    public static function clampTitle(string $title, int $maxChars): string
    {
        return self::truncate(trim($title), ['chars' => $maxChars]);
    }

    /**
     * @param  array{chars?: int, bytes?: int}  $limit
     * @return list<string>
     */
    private static function splitBy(string $text, array $limit, int $level): array
    {
        if (self::fits($text, $limit)) {
            return [$text];
        }
        $sep = self::SEPARATORS[$level] ?? null;
        if ($sep === null) {
            $chunks = [];
            $cur = '';
            foreach (self::graphemes($text) as $g) {
                if ($cur !== '' && ! self::fits($cur.$g, $limit)) {
                    $chunks[] = $cur;
                    $cur = '';
                }
                $cur .= $g;
            }
            if ($cur !== '') {
                $chunks[] = $cur;
            }

            return $chunks;
        }

        $pieces = array_values(array_filter(preg_split($sep, $text) ?: [], static fn ($p) => $p !== ''));
        if (count($pieces) <= 1) {
            return self::splitBy($text, $limit, $level + 1);
        }
        $joiner = match ($level) {
            0 => "\n\n",
            1 => "\n",
            default => ' ',
        };
        $chunks = [];
        $cur = '';
        foreach ($pieces as $piece) {
            $candidate = $cur !== '' ? $cur.$joiner.$piece : $piece;
            if (self::fits($candidate, $limit)) {
                $cur = $candidate;

                continue;
            }
            if ($cur !== '') {
                $chunks[] = $cur;
            }
            if (self::fits($piece, $limit)) {
                $cur = $piece;
            } else {
                $sub = self::splitBy($piece, $limit, $level + 1);
                $cur = (string) array_pop($sub);
                array_push($chunks, ...$sub);
            }
        }
        if ($cur !== '') {
            $chunks[] = $cur;
        }

        return $chunks;
    }

    /**
     * @return list<string>
     */
    private static function graphemes(string $s): array
    {
        if (function_exists('grapheme_str_split')) {
            $parts = grapheme_str_split($s);
            if (is_array($parts)) {
                return array_values(array_filter($parts, 'is_string'));
            }
        }
        preg_match_all('/\X/u', $s, $m);

        return $m[0];
    }
}
