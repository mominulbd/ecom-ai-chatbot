<?php

declare(strict_types=1);

namespace App\Services\Ai\Engine;

/**
 * Escalation heuristics (research/09 §4.5): cheap, deterministic checks before calling the model.
 *
 * Handoff reasons used across the engine: explicit_human_request, refund_or_complaint, angry_customer,
 * repeated_question, repeated_failure, low_confidence, no_retrieval_hits, model_requested, verifier_failed,
 * invalid_output, order_needs_approval, ai_unavailable.
 */
final class Escalation
{
    public const REASONS = [
        'explicit_human_request', 'refund_or_complaint', 'angry_customer', 'repeated_question', 'repeated_failure',
        'low_confidence', 'no_retrieval_hits', 'model_requested', 'verifier_failed', 'invalid_output',
        'order_needs_approval', 'ai_unavailable',
    ];

    /** Handoff categories stored in conversations.handoff_reason (shared with ANALYTICS / inbox). */
    public const CATEGORIES = ['customer_request', 'angry_customer', 'low_confidence', 'repeated_failure', 'ai_unavailable', 'policy', 'other'];

    /** Maps a detailed engine reason (REASONS, outside_working_hours, …) to its handoff category. */
    public static function category(string $reason): string
    {
        return match ($reason) {
            'explicit_human_request' => 'customer_request',
            'angry_customer' => 'angry_customer',
            'low_confidence', 'no_retrieval_hits', 'model_requested' => 'low_confidence',
            'repeated_question', 'repeated_failure' => 'repeated_failure',
            'ai_unavailable' => 'ai_unavailable',
            'refund_or_complaint', 'verifier_failed', 'order_needs_approval' => 'policy',
            default => in_array($reason, self::CATEGORIES, true) ? $reason : 'other',
        };
    }

    /** Built-in phrases asking for a person (Bangla, Banglish, English). Workspace handoff keywords are added on top. */
    private const HUMAN_REQUEST = [
        '/\b(?:human|real person|live agent|representative|customer care|customer service|talk to (?:a |an )?(?:person|agent|someone))\b/iu',
        '/\bagent\b/iu',
        '/\bmanush\w*\b/iu',
        '/মানুষ/u',
        '/প্রতিনিধি/u',
        '/কাস্টমার\s*কেয়ার/u',
        '/(?:admin|এডমিন|অ্যাডমিন)\s*(?:er|এর)?\s*(?:sathe|shathe|সাথে|ke|কে)/iu',
        '/\b(?:call|phone)\s*(?:me|dao|den|diben|korun|koren)\b/iu',
        '/(?:কল|ফোন)\s*(?:দিন|দেন|করুন|করেন|দিবেন)/u',
        '/\bbot\s*(?:na|noy)\b/iu',
    ];

    /** Refund / complaint intent. Policy questions ("return policy ki?") are deliberately not matched. */
    private const COMPLAINT = [
        '/\brefund\b/iu',
        '/রিফান্ড/u',
        '/(?:taka|টাকা)\s*(?:ferot|ফেরত)/iu',
        '/(?:ferot|ফেরত|return)\s*(?:chai|চাই|dite chai|দিতে চাই|korte chai|করতে চাই|nite hobe|নিতে হবে)/iu',
        '/\b(?:complain|complaint|scam|fraud|cheat(?:ed|ing)?|fake product|wrong product|damaged|broken|defective)\b/iu',
        '/(?:অভিযোগ|প্রতারণা|প্রতারক|ঠকা(?:ইছেন|লেন|নো)|ভুয়া|নকল|ভাঙা|ভাঙ্গা|ছেঁড়া|নষ্ট|ভুল\s*(?:প্রোডাক্ট|পণ্য|মাল))/u',
        '/\b(?:nosto|vanga|bhanga|chera|thokaisen|thokailen|batpar|vua|bhua|faltu product|vul product|bhul product)\b/iu',
        '/(?:pai\s*nai|paini|পাইনি|পাই\s*নাই|এখনো\s*পাইনি|ekhono\s*pai\s*nai)/iu',
    ];

    /** Anger / abuse markers (an angry customer goes to a person, not to the bot). */
    private const ANGRY = [
        '/\b(?:worst|useless|rubbish|nonsense|stupid|idiot|shame on you|disgusting|pathetic|ridiculous)\b/iu',
        '/\b(?:faltu|baje|bajey|fajlami|fazlami|batpari|chor|chitar|bekar|ki shuru korsen|moja paisen|lojja)\b/iu',
        '/(?:ফালতু|বাজে|ফাজলামি|বাটপার|চোর|বেকার|লজ্জা|বিরক্ত|মেজাজ\s*খারাপ|রাগ)/u',
        '/!{3,}/u',
        '/😡|🤬|😠|👎/u',
    ];

    private const STOP = ['the', 'a', 'is', 'ki', 'ta', 'ti', 'na', 'vai', 'bhai', 'apu', 'plz', 'please', 'কি', 'টা', 'ভাই', 'আপু'];

    /**
     * @param  list<string>  $extraKeywords
     */
    public static function isExplicitHumanRequest(string $text, array $extraKeywords = []): bool
    {
        foreach (self::HUMAN_REQUEST as $re) {
            if (preg_match($re, $text) === 1) {
                return true;
            }
        }
        foreach ($extraKeywords as $k) {
            if (self::containsKeyword($text, (string) $k)) {
                return true;
            }
        }

        return false;
    }

    public static function isRefundOrComplaint(string $text): bool
    {
        foreach (self::COMPLAINT as $re) {
            if (preg_match($re, $text) === 1) {
                return true;
            }
        }

        return false;
    }

    public static function isAngry(string $text): bool
    {
        foreach (self::ANGRY as $re) {
            if (preg_match($re, $text) === 1) {
                return true;
            }
        }
        // Shouting: a long message mostly in capitals.
        $letters = preg_replace('/[^A-Za-z]/', '', $text) ?? '';

        return strlen($letters) >= 12 && strtoupper($letters) === $letters;
    }

    /** Jaccard similarity over content tokens. */
    public static function similarity(string $a, string $b): float
    {
        $ta = array_unique(self::tokens($a));
        $tb = array_unique(self::tokens($b));
        if ($ta === [] || $tb === []) {
            return 0.0;
        }
        $inter = count(array_intersect($ta, $tb));

        return $inter / (count($ta) + count($tb) - $inter);
    }

    /**
     * How many earlier customer messages (each answered by the AI since) are near-duplicates of the latest one.
     *
     * @param  list<array{role: string, text: string}>  $turns
     */
    public static function repeatedQuestionCount(array $turns, float $threshold = 0.75): int
    {
        $lastIdx = -1;
        foreach ($turns as $i => $t) {
            if ($t['role'] === 'customer') {
                $lastIdx = $i;
            }
        }
        if ($lastIdx < 0) {
            return 0;
        }
        $last = $turns[$lastIdx]['text'];
        if (count(self::tokens($last)) < 2) {
            return 0;
        }

        $count = 0;
        $answeredSince = false;
        for ($i = $lastIdx - 1; $i >= 0 && $i >= $lastIdx - 12; $i--) {
            $t = $turns[$i];
            if ($t['role'] === 'ai') {
                $answeredSince = true;
            }
            if ($t['role'] === 'customer' && $answeredSince && self::similarity($t['text'], $last) >= $threshold) {
                $count++;
            }
        }

        return $count;
    }

    /**
     * Consecutive AI turns since the last human/agent turn that the AI marked as low-confidence or verifier-failed
     * (stored in messages.ai_meta). Three in a row means the AI keeps failing: hand over.
     *
     * @param  list<array{role: string, text: string, failed?: bool}>  $turns
     */
    public static function recentAiFailures(array $turns): int
    {
        $count = 0;
        for ($i = count($turns) - 1; $i >= 0; $i--) {
            $t = $turns[$i];
            if ($t['role'] === 'agent') {
                break;
            }
            if ($t['role'] === 'ai') {
                if (! ($t['failed'] ?? false)) {
                    break;
                }
                $count++;
            }
        }

        return $count;
    }

    /**
     * Checks run before calling the model.
     *
     * @param  list<array{role: string, text: string, failed?: bool}>  $turns
     * @param  array{handoff_keywords?: list<string>, escalation?: string, handoff_on_angry?: bool, handoff_on_complaint?: bool}  $rules
     * @return array{handoff: bool, reason: string|null}
     */
    public static function preTurn(array $turns, array $rules = []): array
    {
        $last = '';
        for ($i = count($turns) - 1; $i >= 0; $i--) {
            if ($turns[$i]['role'] === 'customer') {
                $last = $turns[$i]['text'];
                break;
            }
        }
        if (trim($last) === '') {
            return ['handoff' => false, 'reason' => null];
        }

        if (self::isExplicitHumanRequest($last, $rules['handoff_keywords'] ?? [])) {
            return ['handoff' => true, 'reason' => 'explicit_human_request'];
        }
        if (($rules['handoff_on_complaint'] ?? true) && self::isRefundOrComplaint($last)) {
            return ['handoff' => true, 'reason' => 'refund_or_complaint'];
        }
        if (($rules['handoff_on_angry'] ?? true) && self::isAngry($last)) {
            return ['handoff' => true, 'reason' => 'angry_customer'];
        }

        $level = $rules['escalation'] ?? 'balanced';
        if (self::repeatedQuestionCount($turns) >= ($level === 'autonomous' ? 2 : 1)) {
            return ['handoff' => true, 'reason' => 'repeated_question'];
        }
        if (self::recentAiFailures($turns) >= 2) {
            return ['handoff' => true, 'reason' => 'repeated_failure'];
        }

        return ['handoff' => false, 'reason' => null];
    }

    /** Minimum self-reported confidence to send a reply without escalating. */
    public static function confidenceThreshold(?string $level): float
    {
        return match ($level) {
            'cautious' => 0.75,
            'autonomous' => 0.45,
            default => 0.6,
        };
    }

    /**
     * @return list<string>
     */
    private static function tokens(string $text): array
    {
        $t = ReplyVerifier::normalizeNumerals(mb_strtolower($text));
        $t = (string) preg_replace('/[^\p{L}\p{M}\p{N}\s]/u', ' ', $t);
        $parts = preg_split('/\s+/u', $t) ?: [];

        return array_values(array_filter($parts, fn (string $p): bool => $p !== '' && ! in_array($p, self::STOP, true)));
    }

    private static function containsKeyword(string $text, string $keyword): bool
    {
        $k = mb_strtolower(trim($keyword));
        if ($k === '') {
            return false;
        }
        $t = mb_strtolower($text);
        if (preg_match('/^[a-z0-9 ]+$/', $k) === 1) {
            return preg_match('/\b'.preg_replace('/\s+/', '\s+', preg_quote($k, '/')).'\b/i', $t) === 1;
        }

        return str_contains($t, $k);
    }
}
