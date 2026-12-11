<?php

declare(strict_types=1);

namespace App\Services\Ai\Engine;

use App\Enums\DeliveryStatus;
use App\Enums\SenderType;
use App\Models\Conversation;
use App\Models\Message;

/**
 * Loads what the agent needs from a conversation: the recent transcript as plain text, the contact, the rolling
 * summary and whether the AI has spoken yet (the disclosure goes first).
 */
final class ConversationContext
{
    /**
     * @return array{history: list<array{role: string, text: string, failed?: bool, id: string}>, contact: array<string, string|null>|null, summary: string|null, is_first_ai_reply: bool}
     */
    public static function load(Conversation $c, int $limit = 30): array
    {
        $rows = Message::query()
            ->where('conversation_id', $c->id)
            ->where('delivery_status', '!=', DeliveryStatus::Failed->value)
            ->orderByDesc('sent_at')
            ->orderByDesc('created_at')
            ->limit($limit)
            ->get()
            ->reverse()
            ->values();

        $history = [];
        foreach ($rows as $m) {
            $text = self::contentToText((array) $m->content, $m->text);
            if ($text === null || trim($text) === '') {
                continue;
            }
            $meta = (array) ($m->ai_meta ?? []);
            $history[] = [
                'id' => (string) $m->id,
                'role' => $m->sender_type->value,
                'text' => $text,
                'failed' => $m->sender_type === SenderType::Ai && (($meta['verifier']['passed'] ?? true) === false || ($meta['low_confidence'] ?? false) === true),
            ];
        }

        $contact = $c->contact;

        return [
            'history' => $history,
            'contact' => $contact ? [
                'name' => $contact->display_name,
                'phone' => $contact->phone,
                'district' => $contact->district,
                'address' => $contact->address,
            ] : null,
            'summary' => $c->summary,
            'is_first_ai_reply' => ! Message::query()->where('conversation_id', $c->id)->where('sender_type', SenderType::Ai->value)->exists(),
        ];
    }

    /**
     * Renders stored message content as plain text for the model. Null for internal-only content (system events).
     *
     * @param  array<string, mixed>  $content
     */
    public static function contentToText(array $content, ?string $fallback): ?string
    {
        $type = $content['type'] ?? null;

        return match ($type) {
            null => $fallback,
            'text' => (string) ($content['text'] ?? $fallback ?? ''),
            'media' => trim(implode(' ', array_filter([
                ...array_map(function ($a): string {
                    $a = (array) $a;
                    if (($a['kind'] ?? '') === 'audio') {
                        return filled($a['transcript'] ?? null) ? '[voice note] '.$a['transcript'] : '[voice note, not transcribed]';
                    }

                    return '['.($a['kind'] ?? 'file').(filled($a['file_name'] ?? null) ? ': '.$a['file_name'] : '').']';
                }, (array) ($content['attachments'] ?? [])),
                $content['text'] ?? null,
            ]))),
            'products' => trim(($content['text'] ?? '').' [product cards: '.implode(', ', array_map(fn ($p) => (string) ((array) $p)['title'], (array) ($content['products'] ?? []))).']'),
            'order_confirmation' => ($content['text'] ?? '').' [order #'.($content['order_number'] ?? '?').(($content['confirmed'] ?? false) ? ', confirmed' : ', awaiting confirmation').']',
            'postback' => '[button] '.($content['title'] ?? ''),
            'location' => '[location] '.($content['label'] ?? (($content['latitude'] ?? '').','.($content['longitude'] ?? ''))),
            'template' => $content['text'] ?? '[template '.($content['name'] ?? '').']',
            'event' => null,
            default => $content['text'] ?? $fallback,
        };
    }
}
