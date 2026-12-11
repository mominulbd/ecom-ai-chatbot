<?php

declare(strict_types=1);

namespace App\Actions\Channels;

use Illuminate\Support\Str;

/**
 * Plain-text rendering of a messages.content value (messages.text and the conversation list preview).
 */
final class MessagePreview
{
    /**
     * @param  array<string, mixed>  $content
     */
    public static function text(array $content): ?string
    {
        $t = match ($content['type'] ?? null) {
            'text', 'media', 'products', 'order_confirmation', 'template', 'unsupported' => $content['text'] ?? null,
            'postback' => $content['title'] ?? null,
            'location' => $content['label'] ?? null,
            default => null,
        };

        return is_string($t) && trim($t) !== '' ? $t : null;
    }

    /**
     * @param  array<string, mixed>  $content
     */
    public static function preview(array $content, int $limit = 140): string
    {
        $text = self::text($content);
        if ($text !== null) {
            return Str::limit((string) preg_replace('/\s+/u', ' ', $text), $limit);
        }

        return match ($content['type'] ?? null) {
            'media' => '['.($content['attachments'][0]['kind'] ?? 'file').']',
            'location' => '[location]',
            'products' => '[products]',
            default => '['.($content['provider_type'] ?? $content['type'] ?? 'message').']',
        };
    }
}
