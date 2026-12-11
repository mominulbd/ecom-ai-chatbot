<?php

declare(strict_types=1);

namespace App\Services\Ai\Engine;

use App\Enums\PlaybookKey;
use App\Support\BanglaDigits;

/**
 * L1 playbook configs with defaults, plus the pure matching helpers.
 *
 * welcome: {message, quick_replies: [{title, payload}], channels: [messenger|instagram|whatsapp], ai_continues}
 * comment_reply_dm: {trigger: any|keywords, keywords: [], post_scope: {type: all|posts, post_ids: []},
 *   public_replies: [], ai_public_reply, private_message, ai_private_reply, hide_comment, channels: [fb_comments|instagram]}
 */
final class PlaybookConfig
{
    /**
     * @return array<string, mixed>
     */
    public static function defaults(PlaybookKey $key): array
    {
        return match ($key) {
            PlaybookKey::Welcome => [
                'message' => 'আসসালামু আলাইকুম {{name}}! {{business}}-এ আপনাকে স্বাগতম 🌸 কীভাবে সাহায্য করতে পারি?',
                'quick_replies' => [],
                'channels' => ['messenger', 'instagram', 'whatsapp'],
                'ai_continues' => true,
            ],
            PlaybookKey::CommentReplyDm => [
                'trigger' => 'any',
                'keywords' => [],
                'post_scope' => ['type' => 'all', 'post_ids' => []],
                'public_replies' => ['ধন্যবাদ {{name}}! বিস্তারিত ইনবক্সে পাঠিয়েছি ✅'],
                'ai_public_reply' => false,
                'private_message' => 'আসসালামু আলাইকুম {{name}}! আপনার কমেন্টের জন্য ধন্যবাদ। কোন প্রোডাক্টটি সম্পর্কে জানতে চান?',
                'ai_private_reply' => false,
                'hide_comment' => false,
                'channels' => ['fb_comments', 'instagram'],
            ],
        };
    }

    /**
     * @param  array<string, mixed>|null  $raw
     * @return array<string, mixed>
     */
    public static function normalize(PlaybookKey $key, ?array $raw): array
    {
        $cfg = array_merge(self::defaults($key), array_intersect_key($raw ?? [], self::defaults($key)));

        if ($key === PlaybookKey::Welcome) {
            $cfg['message'] = trim((string) $cfg['message']);
            $cfg['quick_replies'] = array_values(array_filter(array_map(
                fn ($q): ?array => is_array($q) && filled($q['title'] ?? null) ? ['title' => mb_substr(trim((string) $q['title']), 0, 20), 'payload' => (string) ($q['payload'] ?? $q['title'])] : null,
                (array) $cfg['quick_replies'],
            )));
            $cfg['channels'] = array_values(array_intersect(['messenger', 'instagram', 'whatsapp'], (array) $cfg['channels']));
            $cfg['ai_continues'] = (bool) $cfg['ai_continues'];

            return $cfg;
        }

        $cfg['trigger'] = in_array($cfg['trigger'], ['any', 'keywords'], true) ? $cfg['trigger'] : 'any';
        $cfg['keywords'] = array_values(array_filter(array_map(fn ($k): string => trim((string) $k), (array) $cfg['keywords'])));
        $scope = (array) $cfg['post_scope'];
        $cfg['post_scope'] = [
            'type' => ($scope['type'] ?? 'all') === 'posts' ? 'posts' : 'all',
            'post_ids' => array_values(array_filter(array_map('strval', (array) ($scope['post_ids'] ?? [])))),
        ];
        $cfg['public_replies'] = array_values(array_filter(array_map(fn ($r): string => trim((string) $r), (array) $cfg['public_replies'])));
        $cfg['private_message'] = filled($cfg['private_message']) ? trim((string) $cfg['private_message']) : null;
        foreach (['ai_public_reply', 'ai_private_reply', 'hide_comment'] as $b) {
            $cfg[$b] = (bool) $cfg[$b];
        }
        $cfg['channels'] = array_values(array_intersect(['fb_comments', 'instagram'], (array) $cfg['channels']));

        return $cfg;
    }

    public static function normalizeForMatch(string $text): string
    {
        return trim((string) preg_replace('/\s+/u', ' ', mb_strtolower(BanglaDigits::toLatin($text))));
    }

    /**
     * Empty keyword list = any comment. Case-insensitive, Bangla-digit tolerant substring match.
     *
     * @param  list<string>  $keywords
     */
    public static function matchesKeywords(string $text, array $keywords): bool
    {
        $list = array_values(array_filter(array_map(self::normalizeForMatch(...), $keywords)));
        if ($list === []) {
            return true;
        }
        $hay = self::normalizeForMatch($text);
        foreach ($list as $k) {
            if (str_contains($hay, $k)) {
                return true;
            }
        }

        return false;
    }

    /**
     * @param  array{type: string, post_ids: list<string>}  $scope
     */
    public static function inPostScope(string $postExternalId, array $scope): bool
    {
        return $scope['type'] === 'all' || in_array($postExternalId, $scope['post_ids'], true);
    }

    /**
     * Picks one of the configured reply variants at random.
     *
     * @param  list<string>  $items
     */
    public static function pick(array $items): ?string
    {
        return $items === [] ? null : $items[array_rand($items)];
    }
}
