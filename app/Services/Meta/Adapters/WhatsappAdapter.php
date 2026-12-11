<?php

declare(strict_types=1);

namespace App\Services\Meta\Adapters;

use App\Enums\ChannelType;
use App\Services\Meta\Data\ChannelCredentials;
use App\Services\Meta\Data\SendOptions;
use App\Services\Meta\Data\SendResult;
use App\Services\Meta\Exceptions\MetaApiException;
use App\Services\Meta\Exceptions\MetaErrorKind;
use App\Services\Meta\TextSplitter;
use App\Services\Meta\WhatsappTemplates;
use InvalidArgumentException;

/**
 * WhatsApp Cloud API with the business (system-user) token from Embedded Signup:
 * POST /{phone-number-id}/messages, templates on /{waba-id}/message_templates.
 */
class WhatsappAdapter extends BaseAdapter
{
    public const string TEMPLATE_FIELDS = 'id,name,language,status,category,components,rejected_reason,quality_score,parameter_format';

    private const int INTERACTIVE_BODY_MAX = 1024;

    public function type(): ChannelType
    {
        return ChannelType::Whatsapp;
    }

    private static function waba(ChannelCredentials $cred): string
    {
        if (! $cred->externalParentId) {
            self::invalid('WhatsApp connection has no WABA id');
        }

        return $cred->externalParentId;
    }

    /**
     * @param  array<string, mixed>  $payload
     * @return array<string, mixed>
     */
    private function send(ChannelCredentials $cred, string $to, array $payload, ?string $replyTo = null): array
    {
        $body = ['messaging_product' => 'whatsapp', 'recipient_type' => 'individual', 'to' => $to, ...$payload];
        if ($replyTo !== null) {
            $body['context'] = ['message_id' => $replyTo];
        }

        return $this->graph->post('/'.$cred->externalId.'/messages', ['token' => $cred->accessToken, 'json' => $body]);
    }

    /**
     * @param  list<array<string, mixed>>  $results
     */
    private static function collect(array $results): SendResult
    {
        $ids = [];
        $recipient = null;
        foreach ($results as $r) {
            foreach ((array) ($r['messages'] ?? []) as $m) {
                if (! empty($m['id'])) {
                    $ids[] = (string) $m['id'];
                }
            }
            $recipient ??= $r['contacts'][0]['wa_id'] ?? null;
        }

        return new SendResult($ids, $recipient);
    }

    public function sendText(ChannelCredentials $cred, string $to, string $text, ?SendOptions $opts = null): SendResult
    {
        $opts ??= new SendOptions;
        $chunks = TextSplitter::split($text, TextSplitter::limitFor(ChannelType::Whatsapp));
        if ($chunks === []) {
            self::invalid('Message text is empty');
        }
        $results = [];
        foreach ($chunks as $i => $chunk) {
            $results[] = $this->send($cred, $to, ['type' => 'text', 'text' => ['body' => $chunk, 'preview_url' => (bool) preg_match('#https?://#', $chunk)]], $i === 0 ? $opts->replyToExternalId : null);
        }

        return self::collect($results);
    }

    /**
     * <= 3 options: reply buttons; <= 10: list message (more are cut).
     *
     * @param  list<array{title: string, payload: string}>  $replies
     */
    public function sendQuickReplies(ChannelCredentials $cred, string $to, string $text, array $replies, ?SendOptions $opts = null): SendResult
    {
        $opts ??= new SendOptions;
        if ($replies === []) {
            return $this->sendText($cred, $to, $text, $opts);
        }
        $chunks = TextSplitter::split($text, ['chars' => self::INTERACTIVE_BODY_MAX]);
        if ($chunks === []) {
            self::invalid('Quick replies need a message text');
        }
        $results = [];
        foreach (array_slice($chunks, 0, -1) as $chunk) {
            $results[] = $this->send($cred, $to, ['type' => 'text', 'text' => ['body' => $chunk]], $results === [] ? $opts->replyToExternalId : null);
        }
        $body = ['text' => (string) end($chunks)];
        $replyTo = $results === [] ? $opts->replyToExternalId : null;

        if (count($replies) <= 3) {
            $interactive = ['type' => 'button', 'body' => $body, 'action' => ['buttons' => array_map(static fn ($r) => [
                'type' => 'reply', 'reply' => ['id' => mb_substr((string) $r['payload'], 0, 256), 'title' => TextSplitter::clampTitle((string) $r['title'], 20)],
            ], $replies)]];
        } else {
            $choose = $opts->labels['choose'] ?? ($opts->locale === 'en' ? 'Options' : 'বেছে নিন');
            $interactive = ['type' => 'list', 'body' => $body, 'action' => [
                'button' => TextSplitter::clampTitle($choose, 20),
                'sections' => [['title' => TextSplitter::clampTitle($choose, 24), 'rows' => array_map(static fn ($r) => [
                    'id' => mb_substr((string) $r['payload'], 0, 200), 'title' => TextSplitter::clampTitle((string) $r['title'], 24),
                ], array_slice($replies, 0, 10))]],
            ]];
        }
        $results[] = $this->send($cred, $to, ['type' => 'interactive', 'interactive' => $interactive], $replyTo);

        return self::collect($results);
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
                if (! empty($content['confirmed']) || empty($content['order_id'])) {
                    return $this->sendText($cred, $to, (string) $content['text'], $opts);
                }

                return $this->sendQuickReplies($cred, $to, (string) $content['text'], [
                    ['title' => $opts->labels['confirm'] ?? ($opts->locale === 'en' ? 'Confirm' : 'কনফার্ম'), 'payload' => self::ORDER_CONFIRM_PREFIX.$content['order_id']],
                    ['title' => $opts->labels['cancel'] ?? ($opts->locale === 'en' ? 'Cancel' : 'বাতিল'), 'payload' => self::ORDER_CANCEL_PREFIX.$content['order_id']],
                ], $opts);
            case 'postback':
                return $this->sendText($cred, $to, (string) ($content['title'] ?? ''), $opts);
            case 'location':
                return self::collect([$this->send($cred, $to, ['type' => 'location', 'location' => array_filter([
                    'latitude' => (float) $content['latitude'],
                    'longitude' => (float) $content['longitude'],
                    'name' => $content['label'] ?? null,
                ], static fn ($v) => $v !== null)], $opts->replyToExternalId)]);
            case 'template':
                return $this->sendTemplate($cred, $to, $content);
            case 'media':
                $results = [];
                $caption = trim((string) ($content['text'] ?? '')) !== '' ? TextSplitter::truncate(trim((string) $content['text']), ['chars' => 1024]) : null;
                $captionUsed = false;
                foreach (array_values((array) ($content['attachments'] ?? [])) as $i => $a) {
                    if (empty($a['url'])) {
                        self::invalid('Attachment has no public URL (rehost first)');
                    }
                    $type = ($a['kind'] ?? 'file') === 'file' ? 'document' : (string) $a['kind'];
                    $media = ['link' => (string) $a['url']];
                    if ($i === 0 && $caption !== null && in_array($type, ['image', 'video', 'document'], true)) {
                        $media['caption'] = $caption;
                        $captionUsed = true;
                    }
                    if ($type === 'document' && ! empty($a['file_name'])) {
                        $media['filename'] = (string) $a['file_name'];
                    }
                    $results[] = $this->send($cred, $to, ['type' => $type, $type => $media], $i === 0 ? $opts->replyToExternalId : null);
                }
                if ($caption !== null && ! $captionUsed) {
                    $results[] = $this->send($cred, $to, ['type' => 'text', 'text' => ['body' => $caption]]);
                }

                return self::collect($results);
            case 'products':
                $result = new SendResult;
                if (trim((string) ($content['text'] ?? '')) !== '') {
                    $result = $this->sendText($cred, $to, (string) $content['text'], $opts);
                }
                foreach ((array) $content['products'] as $p) {
                    $caption = self::productCaption($p, $opts->locale);
                    $r = ! empty($p['image_url'])
                        ? $this->send($cred, $to, ['type' => 'image', 'image' => ['link' => (string) $p['image_url'], 'caption' => TextSplitter::truncate($caption, ['chars' => 1024])]])
                        : $this->send($cred, $to, ['type' => 'text', 'text' => ['body' => $caption]]);
                    $result = $result->merge(self::collect([$r]));
                }
                $orderable = array_values(array_filter((array) $content['products'], static fn ($p) => ! empty($p['in_stock'])));
                if ($orderable !== []) {
                    $label = $opts->labels['order'] ?? ($opts->locale === 'en' ? 'Order' : 'অর্ডার');
                    $replies = array_map(static fn ($p) => [
                        'title' => count($orderable) === 1 ? $label : $label.': '.$p['title'],
                        'payload' => self::productPayload((string) $p['product_id'], isset($p['variant_id']) ? (string) $p['variant_id'] : null),
                    ], $orderable);
                    $result = $result->merge($this->sendQuickReplies($cred, $to, $opts->labels['choose'] ?? $label, $replies, $opts->withoutReply()));
                }

                return $result;
            case 'event':
                self::invalid('Internal event lines are never sent to customers');
            default:
                self::invalid('Unsupported content cannot be sent');
        }
    }

    /**
     * Sends an approved template (allowed outside the 24 h window). `$content` is a `template` message content.
     *
     * @param  array<string, mixed>  $content
     */
    public function sendTemplate(ChannelCredentials $cred, string $to, array $content): SendResult
    {
        $template = ['name' => (string) $content['name'], 'language' => ['code' => (string) $content['language']]];
        if (! empty($content['components'])) {
            try {
                $components = WhatsappTemplates::toSendComponents(
                    (array) $content['components'],
                    (array) ($content['parameters'] ?? []),
                    $content['header_media_url'] ?? null,
                    $content['header_file_name'] ?? null,
                );
            } catch (InvalidArgumentException $e) {
                self::invalid($e->getMessage());
            }
            if ($components !== []) {
                $template['components'] = $components;
            }
        }

        return self::collect([$this->send($cred, $to, ['type' => 'template', 'template' => $template])]);
    }

    /**
     * POST /{waba-id}/message_templates.
     *
     * @param  array<string, mixed>  $components  normalized components
     * @return array{id: string, status: ?string, category: ?string}
     */
    public function createTemplate(ChannelCredentials $cred, string $name, string $language, string $category, bool $allowCategoryChange, array $components, ?string $headerHandle = null): array
    {
        $r = $this->graph->post('/'.self::waba($cred).'/message_templates', ['token' => $cred->accessToken, 'json' => [
            'name' => $name,
            'language' => $language,
            'category' => $category,
            'allow_category_change' => $allowCategoryChange,
            'parameter_format' => 'positional',
            'components' => WhatsappTemplates::toCreateComponents($components, $headerHandle),
        ]]);
        if (empty($r['id'])) {
            throw MetaApiException::of(MetaErrorKind::Unknown, 'Meta did not return a template id');
        }

        return ['id' => (string) $r['id'], 'status' => $r['status'] ?? null, 'category' => $r['category'] ?? null];
    }

    /**
     * Every template of the WABA (follows cursors).
     *
     * @return list<array<string, mixed>> WhatsappTemplates::fromMeta() rows
     */
    public function listTemplates(ChannelCredentials $cred, int $max = 2000): array
    {
        $all = [];
        $after = null;
        for ($i = 0; $i < 50; $i++) {
            $r = $this->graph->get('/'.self::waba($cred).'/message_templates', ['token' => $cred->accessToken, 'query' => [
                'fields' => self::TEMPLATE_FIELDS, 'limit' => 100, 'after' => $after,
            ]]);
            foreach ((array) ($r['data'] ?? []) as $raw) {
                $t = is_array($raw) ? WhatsappTemplates::fromMeta($raw) : null;
                if ($t !== null) {
                    $all[] = $t;
                }
            }
            $after = ! empty($r['paging']['next']) ? ($r['paging']['cursors']['after'] ?? null) : null;
            if ($after === null || count($all) >= $max) {
                break;
            }
        }

        return array_slice($all, 0, $max);
    }

    /** DELETE /{waba-id}/message_templates (one language version with hsm_id). */
    public function deleteTemplate(ChannelCredentials $cred, string $name, ?string $metaTemplateId = null): void
    {
        $this->graph->delete('/'.self::waba($cred).'/message_templates', ['token' => $cred->accessToken, 'query' => ['name' => $name, 'hsm_id' => $metaTemplateId]]);
    }

    /**
     * Header sample via the Resumable Upload API: POST /{app-id}/uploads, then POST /{upload-id} with the bytes.
     */
    public function uploadTemplateSample(ChannelCredentials $cred, string $bytes, string $mimeType, string $fileName): string
    {
        $appId = $this->graph->appId();
        if ($appId === '') {
            self::invalid('META_APP_ID is not configured');
        }
        $session = $this->graph->post('/'.$appId.'/uploads', ['token' => $cred->accessToken, 'query' => [
            'file_name' => $fileName, 'file_length' => strlen($bytes), 'file_type' => $mimeType,
        ]]);
        if (empty($session['id'])) {
            throw MetaApiException::of(MetaErrorKind::Unknown, 'Meta did not return an upload session');
        }
        $r = $this->graph->uploadBytes((string) $session['id'], $cred->accessToken, $bytes);
        if (empty($r['h'])) {
            throw MetaApiException::of(MetaErrorKind::Unknown, 'Meta did not return an upload handle');
        }

        return (string) $r['h'];
    }

    /** Read receipt (blue ticks) for an inbound message. */
    public function markSeen(ChannelCredentials $cred, string $to, ?string $messageId = null): void
    {
        if ($messageId === null) {
            return;
        }
        $this->graph->post('/'.$cred->externalId.'/messages', ['token' => $cred->accessToken, 'json' => [
            'messaging_product' => 'whatsapp', 'status' => 'read', 'message_id' => $messageId,
        ]]);
    }

    /** Typing indicator (needs the inbound message id; shown with a read receipt). */
    public function typing(ChannelCredentials $cred, string $to, bool $on, ?string $messageId = null): void
    {
        if (! $on || $messageId === null) {
            return;
        }
        $this->graph->post('/'.$cred->externalId.'/messages', ['token' => $cred->accessToken, 'json' => [
            'messaging_product' => 'whatsapp', 'status' => 'read', 'message_id' => $messageId, 'typing_indicator' => ['type' => 'text'],
        ]]);
    }

    /**
     * Resolves a WhatsApp media id to a short-lived download URL.
     *
     * @return array{url: string, mime_type: ?string, size_bytes: ?int, sha256: ?string}
     */
    public function resolveMedia(ChannelCredentials $cred, string $mediaId): array
    {
        $m = $this->graph->get('/'.$mediaId, ['token' => $cred->accessToken, 'query' => ['phone_number_id' => $cred->externalId]]);
        if (empty($m['url'])) {
            throw MetaApiException::of(MetaErrorKind::Unknown, 'WhatsApp media has no URL');
        }

        return [
            'url' => (string) $m['url'],
            'mime_type' => $m['mime_type'] ?? null,
            'size_bytes' => isset($m['file_size']) ? (int) $m['file_size'] : null,
            'sha256' => $m['sha256'] ?? null,
        ];
    }

    /**
     * @return array{body: string, mime_type: ?string}
     */
    public function downloadMedia(ChannelCredentials $cred, string $mediaId, int $maxBytes = 25 * 1024 * 1024): array
    {
        $info = $this->resolveMedia($cred, $mediaId);
        $dl = $this->graph->download($info['url'], $cred->accessToken, $maxBytes);

        return ['body' => $dl['body'], 'mime_type' => $dl['mime_type'] ?? $info['mime_type']];
    }
}
