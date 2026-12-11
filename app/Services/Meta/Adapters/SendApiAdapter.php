<?php

declare(strict_types=1);

namespace App\Services\Meta\Adapters;

use App\Services\Meta\Data\ChannelCredentials;
use App\Services\Meta\Data\SendOptions;
use App\Services\Meta\Data\SendResult;
use App\Services\Meta\TextSplitter;
use App\Support\Money;

/**
 * Shared Messenger Platform Send API rendering for Messenger (graph.facebook.com/{page-id}/messages, Page token)
 * and the Instagram API with Instagram Login (graph.instagram.com/{ig-id}/messages, Bearer IG user token).
 */
abstract class SendApiAdapter extends BaseAdapter
{
    protected int $quickReplyMax = 13;

    /**
     * @param  array<string, mixed>  $body
     * @return array<string, mixed>
     */
    abstract protected function post(ChannelCredentials $cred, array $body): array;

    /** Instagram has no button template: order buttons are sent as quick replies there. */
    abstract protected function supportsButtonTemplate(): bool;

    /**
     * @param  array<string, mixed>  $message
     * @return array<string, mixed>
     */
    protected function sendMessage(ChannelCredentials $cred, string $to, array $message, SendOptions $opts): array
    {
        $envelope = $opts->humanAgentTag
            ? ['recipient' => ['id' => $to], 'messaging_type' => 'MESSAGE_TAG', 'tag' => 'HUMAN_AGENT']
            : ['recipient' => ['id' => $to], 'messaging_type' => 'RESPONSE'];
        if ($opts->replyToExternalId !== null) {
            $message['reply_to'] = ['mid' => $opts->replyToExternalId];
        }

        return $this->post($cred, [...$envelope, 'message' => $message]);
    }

    /**
     * @param  list<array<string, mixed>>  $results
     */
    protected static function collect(array $results): SendResult
    {
        $ids = [];
        $recipient = null;
        foreach ($results as $r) {
            if (! empty($r['message_id'])) {
                $ids[] = (string) $r['message_id'];
            }
            $recipient ??= isset($r['recipient_id']) ? (string) $r['recipient_id'] : null;
        }

        return new SendResult($ids, $recipient);
    }

    public function sendText(ChannelCredentials $cred, string $to, string $text, ?SendOptions $opts = null): SendResult
    {
        $opts ??= new SendOptions;
        $chunks = TextSplitter::split($text, TextSplitter::limitFor($this->type()));
        if ($chunks === []) {
            self::invalid('Message text is empty');
        }
        $results = [];
        foreach ($chunks as $i => $chunk) {
            // Only the first chunk quotes the replied-to message.
            $results[] = $this->sendMessage($cred, $to, ['text' => $chunk], $i === 0 ? $opts : $opts->withoutReply());
        }

        return self::collect($results);
    }

    /**
     * @param  list<array{title: string, payload: string}>  $replies
     */
    public function sendQuickReplies(ChannelCredentials $cred, string $to, string $text, array $replies, ?SendOptions $opts = null): SendResult
    {
        $opts ??= new SendOptions;
        if ($replies === []) {
            return $this->sendText($cred, $to, $text, $opts);
        }
        $chunks = TextSplitter::split($text, TextSplitter::limitFor($this->type()));
        if ($chunks === []) {
            self::invalid('Quick replies need a message text');
        }
        $payload = array_map(static fn (array $r) => [
            'content_type' => 'text',
            'title' => TextSplitter::clampTitle((string) $r['title'], 20),
            'payload' => mb_substr((string) $r['payload'], 0, 1000),
        ], array_slice($replies, 0, $this->quickReplyMax));

        $results = [];
        $last = count($chunks) - 1;
        foreach ($chunks as $i => $chunk) {
            $message = $i === $last ? ['text' => $chunk, 'quick_replies' => $payload] : ['text' => $chunk];
            $results[] = $this->sendMessage($cred, $to, $message, $i === 0 ? $opts : $opts->withoutReply());
        }

        return self::collect($results);
    }

    /**
     * Generic template (product cards) with an "Order" postback button per in-stock product.
     *
     * @param  list<array<mixed>>  $products  product cards: product_id, variant_id?, title, subtitle?, price_minor, image_url?, in_stock
     * @return array<string, mixed>
     */
    protected function sendProducts(ChannelCredentials $cred, string $to, array $products, SendOptions $opts): array
    {
        $elements = [];
        foreach (array_slice($products, 0, 10) as $p) {
            $subtitle = implode(' · ', array_filter([(string) ($p['subtitle'] ?? ''), Money::format((int) ($p['price_minor'] ?? 0), $opts->locale)]));
            $element = [
                'title' => TextSplitter::clampTitle((string) ($p['title'] ?? ''), 80),
                'subtitle' => TextSplitter::clampTitle($subtitle, 80),
            ];
            if (! empty($p['image_url'])) {
                $element['image_url'] = (string) $p['image_url'];
            }
            if (! empty($p['in_stock'])) {
                $element['buttons'] = [[
                    'type' => 'postback',
                    'title' => TextSplitter::clampTitle($opts->labels['order'] ?? 'Order', 20),
                    'payload' => self::productPayload((string) $p['product_id'], isset($p['variant_id']) ? (string) $p['variant_id'] : null),
                ]];
            }
            $elements[] = $element;
        }

        return $this->sendMessage($cred, $to, [
            'attachment' => ['type' => 'template', 'payload' => ['template_type' => 'generic', 'elements' => $elements]],
        ], $opts);
    }

    /**
     * Order summary with Confirm / Cancel postback buttons (button template on Messenger, quick replies on IG).
     *
     * @param  array<string, mixed>  $content
     */
    protected function sendOrderConfirmation(ChannelCredentials $cred, string $to, array $content, SendOptions $opts): SendResult
    {
        $text = (string) ($content['text'] ?? '');
        if (! empty($content['confirmed']) || empty($content['order_id'])) {
            return $this->sendText($cred, $to, $text, $opts);
        }
        $orderId = (string) $content['order_id'];
        $buttons = [
            ['title' => $opts->labels['confirm'] ?? ($opts->locale === 'en' ? 'Confirm' : 'কনফার্ম'), 'payload' => self::ORDER_CONFIRM_PREFIX.$orderId],
            ['title' => $opts->labels['cancel'] ?? ($opts->locale === 'en' ? 'Cancel' : 'বাতিল'), 'payload' => self::ORDER_CANCEL_PREFIX.$orderId],
        ];

        if (! $this->supportsButtonTemplate() || mb_strlen($text) > 640) {
            return $this->sendQuickReplies($cred, $to, $text, $buttons, $opts);
        }

        return self::collect([$this->sendMessage($cred, $to, [
            'attachment' => ['type' => 'template', 'payload' => [
                'template_type' => 'button',
                'text' => $text,
                'buttons' => array_map(static fn ($b) => ['type' => 'postback', 'title' => TextSplitter::clampTitle($b['title'], 20), 'payload' => $b['payload']], $buttons),
            ]],
        ], $opts)]);
    }

    public function sendContent(ChannelCredentials $cred, string $to, array $content, ?SendOptions $opts = null): SendResult
    {
        $opts ??= new SendOptions;

        switch ($content['type'] ?? null) {
            case 'text':
                return ! empty($content['quick_replies'])
                    ? $this->sendQuickReplies($cred, $to, (string) $content['text'], $content['quick_replies'], $opts)
                    : $this->sendText($cred, $to, (string) $content['text'], $opts);
            case 'order_confirmation':
                return $this->sendOrderConfirmation($cred, $to, $content, $opts);
            case 'postback':
                return $this->sendText($cred, $to, (string) ($content['title'] ?? ''), $opts);
            case 'location':
                return $this->sendText($cred, $to, implode("\n", array_filter([
                    (string) ($content['label'] ?? ''),
                    self::mapsLink((float) $content['latitude'], (float) $content['longitude']),
                ])), $opts);
            case 'media':
                $result = new SendResult;
                if (trim((string) ($content['text'] ?? '')) !== '') {
                    $result = $this->sendText($cred, $to, (string) $content['text'], $opts);
                }
                foreach ((array) ($content['attachments'] ?? []) as $a) {
                    if (empty($a['url'])) {
                        self::invalid('Attachment has no public URL (rehost first)');
                    }
                    $kind = ($a['kind'] ?? 'file') === 'sticker' ? 'image' : (string) ($a['kind'] ?? 'file');
                    $r = $this->sendMessage($cred, $to, ['attachment' => ['type' => $kind, 'payload' => ['url' => $a['url'], 'is_reusable' => true]]], $opts->withoutReply());
                    $result = $result->merge(self::collect([$r]));
                }

                return $result;
            case 'products':
                $result = new SendResult;
                if (trim((string) ($content['text'] ?? '')) !== '') {
                    $result = $this->sendText($cred, $to, (string) $content['text'], $opts);
                }

                return $result->merge(self::collect([$this->sendProducts($cred, $to, array_values(array_filter((array) ($content['products'] ?? []), 'is_array')), $opts->withoutReply())]));
            case 'template':
                self::invalid($this->type()->value.' does not support WhatsApp templates');
            case 'event':
                self::invalid('Internal event lines are never sent to customers');
            default:
                self::invalid('Unsupported content cannot be sent');
        }
    }

    protected function senderAction(ChannelCredentials $cred, string $to, string $action): void
    {
        $this->post($cred, ['recipient' => ['id' => $to], 'sender_action' => $action]);
    }

    public function markSeen(ChannelCredentials $cred, string $to, ?string $messageId = null): void
    {
        $this->senderAction($cred, $to, 'mark_seen');
    }

    public function typing(ChannelCredentials $cred, string $to, bool $on, ?string $messageId = null): void
    {
        $this->senderAction($cred, $to, $on ? 'typing_on' : 'typing_off');
    }

    public function privateReply(ChannelCredentials $cred, string $commentId, string $text): SendResult
    {
        $first = TextSplitter::split($text, TextSplitter::limitFor($this->type()))[0] ?? null;
        if ($first === null) {
            self::invalid('Private reply text is empty');
        }
        // Only ONE private reply is allowed per comment: never split it into several sends.
        $r = $this->post($cred, ['recipient' => ['comment_id' => $commentId], 'message' => ['text' => $first]]);

        return self::collect([$r]);
    }
}
