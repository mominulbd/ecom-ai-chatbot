<?php

declare(strict_types=1);

namespace App\Services\Ai\Engine;

/**
 * Heading/paragraph-aware chunking for knowledge documents (research/09 §2.3): about 300-500 tokens per chunk with
 * ~12% overlap. Bangla sentences split on the dari (।), ?, ! and newlines (no English sentence tokenizer).
 */
final class TextChunker
{
    /**
     * @return list<string>
     */
    public static function chunk(string $text, ?int $maxChars = null, ?int $overlap = null): array
    {
        $maxChars ??= (int) config('ai-engine.knowledge.chunk_chars', 1400);
        $overlap ??= (int) config('ai-engine.knowledge.chunk_overlap', 180);

        $text = self::clean($text);
        if ($text === '') {
            return [];
        }

        // Paragraphs first, then sentences for long paragraphs.
        $units = [];
        foreach (preg_split('/\n{2,}/u', $text) ?: [] as $para) {
            $para = trim($para);
            if ($para === '') {
                continue;
            }
            if (mb_strlen($para) <= $maxChars) {
                $units[] = $para;

                continue;
            }
            foreach (preg_split('/(?<=[।?!.])\s+|\n/u', $para) ?: [] as $sentence) {
                $sentence = trim($sentence);
                while (mb_strlen($sentence) > $maxChars) {
                    $units[] = mb_substr($sentence, 0, $maxChars);
                    $sentence = mb_substr($sentence, $maxChars);
                }
                if ($sentence !== '') {
                    $units[] = $sentence;
                }
            }
        }

        $chunks = [];
        $current = '';
        foreach ($units as $u) {
            $candidate = $current === '' ? $u : $current."\n".$u;
            if (mb_strlen($candidate) <= $maxChars) {
                $current = $candidate;

                continue;
            }
            if ($current !== '') {
                $chunks[] = $current;
                $tail = $overlap > 0 ? mb_substr($current, -$overlap) : '';
                // Start the overlap at a word boundary.
                $space = mb_strpos($tail, ' ');
                $tail = $space !== false ? mb_substr($tail, $space + 1) : $tail;
                $current = $tail !== '' && mb_strlen($tail."\n".$u) <= $maxChars ? $tail."\n".$u : $u;
            } else {
                $current = $u;
            }
        }
        if (trim($current) !== '') {
            $chunks[] = $current;
        }

        return array_map('trim', $chunks);
    }

    public static function clean(string $text): string
    {
        $text = str_replace(["\r\n", "\r", "\f"], "\n", $text);
        $text = (string) preg_replace('/[\x{0000}-\x{0008}\x{000B}\x{000E}-\x{001F}\x{007F}]/u', '', $text); // control chars (keep ZWJ/ZWNJ)
        $text = (string) preg_replace('/[ \t]+/u', ' ', $text);
        $text = (string) preg_replace('/ *\n */u', "\n", $text);

        return trim((string) preg_replace('/\n{3,}/u', "\n\n", $text));
    }

    /** Rough token estimate (Bangla ~ 1 token per 2.5 chars, Latin ~ 1 per 4). */
    public static function estimateTokens(string $text): int
    {
        $bn = preg_match_all('/[\x{0980}-\x{09FF}]/u', $text);
        $other = mb_strlen($text) - $bn;

        return (int) ceil($bn / 2.5 + $other / 4);
    }
}
