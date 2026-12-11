<?php

declare(strict_types=1);

namespace App\Services\Meta;

use App\Enums\ChannelType;
use App\Enums\WebhookProvider;
use App\Services\Channels\Data\InboundCommentData;
use App\Services\Channels\Data\InboundMessageData;
use App\Services\Channels\Data\InboundStatusData;
use App\Services\Channels\Data\InboundTemplateData;
use App\Services\Channels\Data\MediaRef;
use App\Services\Channels\Data\ParsedEvent;
use Carbon\CarbonImmutable;

/**
 * Meta webhook normalization (legacy webhook.ts). Pure, never throws on unknown shapes:
 *   object "page"                      -> Messenger messaging/standby + feed comments (fb_comments)
 *   object "instagram"                 -> IG Login messaging + comments / live_comments
 *   object "whatsapp_business_account" -> messages, statuses, coexistence echoes/history, account + template updates
 */
final class WebhookParser
{
    /** Facebook "Page Inbox" app ids that echo human replies typed in Meta Business Suite. */
    private const array PAGE_INBOX_APP_IDS = ['263902037430900'];

    /** @var array<string, int> */
    public array $ignored = [];

    /** @var list<ParsedEvent> */
    private array $out = [];

    public function __construct(private readonly ?string $appId = null, private readonly ?string $instagramAppId = null) {}

    public static function providerFor(mixed $object): ?WebhookProvider
    {
        return match ($object) {
            'page' => WebhookProvider::MetaPage,
            'instagram' => WebhookProvider::MetaInstagram,
            'whatsapp_business_account' => WebhookProvider::MetaWhatsapp,
            default => null,
        };
    }

    /**
     * @param  array<string, mixed>  $body
     * @return list<ParsedEvent>
     */
    public function parse(array $body): array
    {
        $this->out = [];
        $this->ignored = [];
        $provider = self::providerFor($body['object'] ?? null);
        if ($provider === null) {
            return [];
        }

        foreach (self::arr($body['entry'] ?? null) as $entry) {
            if (! is_array($entry) || ($entryId = self::str($entry['id'] ?? null)) === null) {
                $this->bump('entry_without_id');

                continue;
            }
            $entryTime = $entry['time'] ?? null;

            if ($provider === WebhookProvider::MetaWhatsapp) {
                foreach (self::arr($entry['changes'] ?? null) as $ch) {
                    if (is_array($ch) && is_array($ch['value'] ?? null)) {
                        $this->waChange($entryId, (string) ($ch['field'] ?? ''), $ch['value'], $entryTime);
                    }
                }

                continue;
            }

            $channel = $provider === WebhookProvider::MetaPage ? ChannelType::Messenger : ChannelType::Instagram;
            foreach (['messaging' => false, 'standby' => true] as $key => $standby) {
                foreach (self::arr($entry[$key] ?? null) as $item) {
                    if (is_array($item)) {
                        $this->messagingItem($item, $channel, $entryId, $standby);
                    }
                }
            }
            foreach (self::arr($entry['changes'] ?? null) as $ch) {
                if (! is_array($ch) || ! is_array($ch['value'] ?? null)) {
                    continue;
                }
                $field = (string) ($ch['field'] ?? '');
                $value = $ch['value'];
                if ($provider === WebhookProvider::MetaPage && $field === 'feed') {
                    $this->feedChange($entryId, $value, $entryTime);
                } elseif ($provider === WebhookProvider::MetaInstagram && in_array($field, ['comments', 'live_comments'], true)) {
                    $this->igComment($entryId, $field, $value, $entryTime);
                } elseif ($provider === WebhookProvider::MetaInstagram && $field === 'messages' && is_array($value['sender'] ?? null)) {
                    $this->messagingItem($value, $channel, $entryId, false);
                } else {
                    $this->bump($provider->value.'_field_'.($field ?: 'unknown'));
                }
            }
        }

        return $this->out;
    }

    /* ------------------------ Messenger / Instagram messaging ------------------------ */

    /**
     * @param  array<string, mixed>  $item
     */
    private function messagingItem(array $item, ChannelType $channel, string $accountId, bool $standby): void
    {
        $senderId = self::str($item['sender']['id'] ?? null);
        $recipientId = self::str($item['recipient']['id'] ?? null);
        $at = self::time($item['timestamp'] ?? null);
        $ch = $channel->value;

        if (is_array($item['message'] ?? null)) {
            $m = $item['message'];
            $mid = self::str($m['mid'] ?? null);
            if ($mid === null) {
                $this->bump('message_without_mid');

                return;
            }
            if (($m['is_deleted'] ?? false) === true) {
                $this->bump('message_deleted');

                return;
            }
            $isEcho = ($m['is_echo'] ?? false) === true;
            $user = $isEcho ? $recipientId : $senderId;
            if ($user === null) {
                $this->bump('message_without_user');

                return;
            }
            $appId = self::str($m['app_id'] ?? null);
            $text = self::str($m['text'] ?? null);

            if (($m['is_unsupported'] ?? false) === true) {
                [$content, $media, $story] = [['type' => 'unsupported', 'provider_type' => 'unsupported', 'text' => null], [], null];
            } else {
                [$content, $media, $story] = $this->messengerAttachments(self::arr($m['attachments'] ?? null), $text);
                $qr = self::str($m['quick_reply']['payload'] ?? null);
                if ($qr !== null && $content['type'] === 'text') {
                    $content = ['type' => 'postback', 'title' => $text ?? $qr, 'payload' => $qr];
                }
            }
            if (is_array($m['reply_to']['story'] ?? null)) {
                $story = ['id' => self::str($m['reply_to']['story']['id'] ?? null), 'url' => self::str($m['reply_to']['story']['url'] ?? null), 'mention' => false];
            }

            $this->push(ParsedEvent::MESSAGE, $channel, $accountId, null, "{$ch}:msg:{$mid}", new InboundMessageData(
                externalUserId: $user,
                externalMessageId: $mid,
                content: $content,
                occurredAt: $at,
                inbound: ! $isEcho,
                origin: $isEcho ? $this->echoOrigin($appId) : null,
                appId: $appId,
                media: $media,
                replyToExternalId: self::str($m['reply_to']['mid'] ?? null),
                referral: self::referral($m['referral'] ?? null) ?? self::referral($item['referral'] ?? null),
                standby: $standby,
                story: $story,
            ));

            return;
        }

        if (is_array($item['postback'] ?? null)) {
            $p = $item['postback'];
            if ($senderId === null) {
                $this->bump('postback_without_user');

                return;
            }
            $payload = self::str($p['payload'] ?? null) ?? '';
            $mid = self::str($p['mid'] ?? null) ?? 'pb:'.$senderId.':'.(self::str($item['timestamp'] ?? null) ?? $at->getTimestampMs());
            $this->push(ParsedEvent::MESSAGE, $channel, $accountId, null, "{$ch}:pb:{$mid}", new InboundMessageData(
                externalUserId: $senderId,
                externalMessageId: $mid,
                content: ['type' => 'postback', 'title' => self::str($p['title'] ?? null) ?? $payload, 'payload' => $payload],
                occurredAt: $at,
                referral: self::referral($p['referral'] ?? null),
                standby: $standby,
            ));

            return;
        }

        foreach (['read' => 'read', 'delivery' => 'delivered'] as $key => $status) {
            if (! is_array($item[$key] ?? null)) {
                continue;
            }
            if ($senderId === null) {
                $this->bump("{$key}_without_user");

                return;
            }
            $r = $item[$key];
            $mids = $key === 'read'
                ? array_filter([self::str($r['mid'] ?? null)])
                : array_values(array_filter(array_map(self::str(...), self::arr($r['mids'] ?? null))));
            $watermark = isset($r['watermark']) && is_numeric($r['watermark']) ? self::time($r['watermark']) : null;
            $this->push(ParsedEvent::STATUS, $channel, $accountId, null, "{$ch}:{$key}:{$senderId}:".($mids[0] ?? ($watermark?->getTimestampMs() ?? $at->getTimestampMs())), new InboundStatusData(
                externalUserId: $senderId,
                status: $status,
                occurredAt: $at,
                externalMessageIds: $mids,
                watermark: $watermark,
            ));

            return;
        }

        if (is_array($item['reaction'] ?? null)) {
            $this->bump('reaction');

            return;
        }
        if (isset($item['optin'])) {
            $this->push(ParsedEvent::ACCOUNT, $channel, $accountId, null, "{$ch}:optin:{$senderId}:".$at->getTimestampMs(), (array) $item['optin'], 'optin');

            return;
        }
        foreach (['pass_thread_control', 'take_thread_control', 'request_thread_control', 'app_roles'] as $key) {
            if (isset($item[$key])) {
                $this->push(ParsedEvent::ACCOUNT, $channel, $accountId, null, "{$ch}:handover:{$key}:{$senderId}:".$at->getTimestampMs(), ['type' => $key, 'value' => $item[$key], 'user' => $senderId], 'messaging_handover');

                return;
            }
        }
        foreach (['referral', 'message_edit', 'response_feedback'] as $key) {
            if (isset($item[$key])) {
                $this->bump($key);

                return;
            }
        }
        $this->bump('messaging_unknown');
    }

    /**
     * @param  list<mixed>  $list
     * @return array{0: array<string, mixed>, 1: list<MediaRef>, 2: array{id: ?string, url: ?string, mention: bool}|null}
     */
    private function messengerAttachments(array $list, ?string $text): array
    {
        $attachments = [];
        $media = [];
        $story = null;
        $location = null;
        $unsupported = [];

        foreach ($list as $raw) {
            if (! is_array($raw)) {
                continue;
            }
            $type = self::str($raw['type'] ?? null) ?? 'unknown';
            $payload = is_array($raw['payload'] ?? null) ? $raw['payload'] : [];
            $url = self::str($payload['url'] ?? null);
            switch ($type) {
                case 'image':
                case 'audio':
                case 'video':
                case 'file':
                    $kind = isset($payload['sticker_id']) ? 'sticker' : $type;
                    $media[] = new MediaRef(count($attachments), $kind, $url, voice: $type === 'audio');
                    $attachments[] = self::attachment($kind);
                    break;
                case 'story_mention':
                    $story = ['id' => self::str($raw['id'] ?? $payload['id'] ?? null), 'url' => $url, 'mention' => true];
                    $media[] = new MediaRef(count($attachments), 'image', $url);
                    $attachments[] = self::attachment('image');
                    break;
                case 'location':
                    $lat = $payload['coordinates']['lat'] ?? null;
                    $lng = $payload['coordinates']['long'] ?? null;
                    if (is_numeric($lat) && is_numeric($lng)) {
                        $location = ['type' => 'location', 'latitude' => (float) $lat, 'longitude' => (float) $lng, 'label' => self::str($raw['title'] ?? null)];
                    } else {
                        $unsupported[] = $type;
                    }
                    break;
                default:
                    $link = $url ?? self::str($raw['url'] ?? null) ?? self::str($payload['title'] ?? null) ?? self::str($raw['title'] ?? null);
                    $unsupported[] = $link ? "{$type}: {$link}" : $type;
            }
        }

        if ($location !== null) {
            return [$location, $media, $story];
        }
        if ($attachments !== []) {
            return [['type' => 'media', 'text' => $text, 'attachments' => $attachments], $media, $story];
        }
        if ($unsupported !== []) {
            $providerType = explode(':', $unsupported[0])[0];
            $links = array_map(static fn ($u) => substr($u, strpos($u, ':') + 2), array_filter($unsupported, static fn ($u) => str_contains($u, ':')));
            $joined = implode("\n", array_filter([$text, ...$links]));

            return [['type' => 'unsupported', 'provider_type' => $providerType, 'text' => $joined !== '' ? $joined : null], $media, $story];
        }

        return [['type' => 'text', 'text' => $text ?? ''], $media, $story];
    }

    /* ------------------------------- Page feed ---------------------------------- */

    /**
     * @param  array<string, mixed>  $value
     */
    private function feedChange(string $pageId, array $value, mixed $entryTime): void
    {
        if (($value['item'] ?? null) !== 'comment') {
            $this->bump('feed_'.(self::str($value['item'] ?? null) ?? 'unknown'));

            return;
        }
        $verb = match ((string) ($value['verb'] ?? '')) {
            'add' => 'add', 'edit', 'edited' => 'edit', 'remove', 'delete' => 'remove', 'hide' => 'hide', 'unhide' => 'unhide', default => null,
        };
        $commentId = self::str($value['comment_id'] ?? null);
        $postId = self::str($value['post_id'] ?? null);
        if ($verb === null || $commentId === null || $postId === null) {
            $this->bump('feed_comment_incomplete');

            return;
        }
        $authorId = self::str($value['from']['id'] ?? null) ?? '';
        $parent = self::str($value['parent_id'] ?? null);
        $created = $value['created_time'] ?? $entryTime;

        $this->push(ParsedEvent::COMMENT, ChannelType::FbComments, $pageId, null, "fb_comments:{$commentId}:{$verb}:".(self::str($created) ?? ''), new InboundCommentData(
            verb: $verb,
            commentId: $commentId,
            postId: $postId,
            authorId: $authorId,
            authorName: self::str($value['from']['name'] ?? null) ?? '',
            text: self::str($value['message'] ?? null) ?? '',
            occurredAt: self::time($created),
            parentCommentId: $parent !== null && $parent !== $postId ? $parent : null,
            isOwn: $authorId !== '' && $authorId === $pageId,
            permalink: self::str($value['post']['permalink_url'] ?? null),
            attachmentUrl: self::str($value['photo'] ?? null) ?? self::str($value['video'] ?? null),
            mediaProductType: self::str($value['post']['status_type'] ?? null),
        ));
    }

    /**
     * @param  array<string, mixed>  $value
     */
    private function igComment(string $igId, string $field, array $value, mixed $entryTime): void
    {
        $commentId = self::str($value['id'] ?? null);
        $postId = self::str($value['media']['id'] ?? null);
        if ($commentId === null || $postId === null) {
            $this->bump('ig_comment_incomplete');

            return;
        }
        $authorId = self::str($value['from']['id'] ?? null) ?? '';
        $this->push(ParsedEvent::COMMENT, ChannelType::Instagram, $igId, null, "instagram:comment:{$commentId}:add", new InboundCommentData(
            verb: 'add',
            commentId: $commentId,
            postId: $postId,
            authorId: $authorId,
            authorName: self::str($value['from']['username'] ?? null) ?? '',
            text: self::str($value['text'] ?? null) ?? '',
            occurredAt: self::time($entryTime),
            parentCommentId: self::str($value['parent_id'] ?? null),
            isOwn: $authorId !== '' && ($authorId === $igId || self::str($value['from']['self_ig_scoped_id'] ?? null) === $igId),
            live: $field === 'live_comments',
            mediaProductType: self::str($value['media']['media_product_type'] ?? null),
        ));
    }

    /* -------------------------------- WhatsApp ---------------------------------- */

    /**
     * @param  array<string, mixed>  $value
     */
    private function waChange(string $wabaId, string $field, array $value, mixed $entryTime): void
    {
        $phoneId = self::str($value['metadata']['phone_number_id'] ?? null);
        $account = function (string $event) use ($wabaId, $phoneId, $value): void {
            $id = $phoneId ?? $wabaId;
            $this->push(ParsedEvent::ACCOUNT, ChannelType::Whatsapp, $id, $wabaId, "whatsapp:{$event}:{$id}:".substr(hash('sha256', (string) json_encode($value)), 0, 32), $value, $event);
        };

        switch ($field) {
            case 'messages':
                if ($phoneId === null) {
                    $this->bump('wa_messages_without_phone');

                    return;
                }
                $names = [];
                foreach (self::arr($value['contacts'] ?? null) as $c) {
                    if (($waId = self::str($c['wa_id'] ?? null)) && ($name = self::str($c['profile']['name'] ?? null))) {
                        $names[$waId] = $name;
                    }
                }
                foreach (self::arr($value['messages'] ?? null) as $m) {
                    if (! is_array($m) || ($from = self::str($m['from'] ?? null)) === null) {
                        $this->bump('wa_message_without_from');

                        continue;
                    }
                    if (($m['type'] ?? null) === 'system') {
                        $this->bump('wa_system_message');

                        continue;
                    }
                    $this->waMessage($wabaId, $phoneId, $m, $from, true, $names[$from] ?? null, false, null);
                }
                foreach (self::arr($value['statuses'] ?? null) as $s) {
                    $id = self::str($s['id'] ?? null);
                    $status = self::str($s['status'] ?? null);
                    $recipient = self::str($s['recipient_id'] ?? null);
                    if (! $id || ! $recipient || ! in_array($status, ['sent', 'delivered', 'read', 'failed'], true)) {
                        $this->bump('wa_status_'.($status ?? 'unknown'));

                        continue;
                    }
                    $err = $s['errors'][0] ?? null;
                    $this->push(ParsedEvent::STATUS, ChannelType::Whatsapp, $phoneId, $wabaId, "whatsapp:status:{$id}:{$status}", new InboundStatusData(
                        externalUserId: $recipient,
                        status: $status,
                        occurredAt: self::time($s['timestamp'] ?? null),
                        externalMessageIds: [$id],
                        error: is_array($err) ? ['code' => self::str($err['code'] ?? null) ?? 'unknown', 'title' => self::str($err['title'] ?? null) ?? self::str($err['message'] ?? null)] : null,
                    ));
                }

                return;
            case 'smb_message_echoes':
                if ($phoneId === null) {
                    $this->bump('wa_echo_without_phone');

                    return;
                }
                foreach (self::arr($value['message_echoes'] ?? null) as $m) {
                    if (is_array($m) && ($to = self::str($m['to'] ?? null))) {
                        $this->waMessage($wabaId, $phoneId, $m, $to, false, null, false, 'wa_business_app');
                    }
                }

                return;
            case 'history':
                if ($phoneId === null) {
                    $this->bump('wa_history_without_phone');

                    return;
                }
                foreach (self::arr($value['history'] ?? null) as $h) {
                    if (self::arr($h['errors'] ?? null) !== []) {
                        $this->bump('wa_history_error');

                        continue;
                    }
                    foreach (self::arr($h['threads'] ?? null) as $thread) {
                        $waId = self::str($thread['id'] ?? null);
                        if ($waId === null) {
                            continue;
                        }
                        foreach (self::arr($thread['messages'] ?? null) as $m) {
                            if (is_array($m)) {
                                $in = self::str($m['from'] ?? null) === $waId;
                                $this->waMessage($wabaId, $phoneId, $m, $waId, $in, null, true, $in ? null : 'wa_business_app');
                            }
                        }
                    }
                }

                return;
            case 'phone_number_quality_update':
                $account('wa_quality_update');

                return;
            case 'phone_number_name_update':
                $account('wa_name_update');

                return;
            case 'account_update':
                $account(($value['event'] ?? null) === 'PARTNER_REMOVED' ? 'wa_partner_removed' : 'wa_account_update');

                return;
            case 'smb_app_state_sync':
                $account('wa_coexistence_state_sync');

                return;
            case 'message_template_status_update':
            case 'message_template_quality_update':
            case 'template_category_update':
                $metaId = self::str($value['message_template_id'] ?? null);
                if ($metaId === null) {
                    $this->bump("wa_{$field}_without_id");

                    return;
                }
                $update = match ($field) {
                    'message_template_status_update' => 'status',
                    'message_template_quality_update' => 'quality',
                    default => 'category',
                };
                $raw = $update === 'status' ? self::str($value['event'] ?? null) : null;
                $other = is_array($value['other_info'] ?? null) ? $value['other_info'] : null;
                $otherText = $other ? implode(': ', array_filter([self::str($other['title'] ?? null), self::str($other['description'] ?? null)])) : '';
                $reason = WhatsappTemplates::normalizeReason($value['reason'] ?? null) ?? ($otherText !== '' ? $otherText : null);
                $newCategory = self::str($value['new_category'] ?? null);

                $this->push(ParsedEvent::TEMPLATE, ChannelType::Whatsapp, $wabaId, $wabaId, "whatsapp:template:{$update}:{$metaId}:".substr(hash('sha256', (string) json_encode($value)), 0, 24), new InboundTemplateData(
                    update: $update,
                    metaTemplateId: $metaId,
                    occurredAt: self::time($value['timestamp'] ?? $entryTime),
                    name: self::str($value['message_template_name'] ?? null),
                    language: self::str($value['message_template_language'] ?? null),
                    status: $raw ? WhatsappTemplates::normalizeStatus($raw) : null,
                    rawStatus: $raw,
                    reason: $update === 'status' ? $reason : null,
                    qualityRating: $update === 'quality' ? strtoupper((string) ($value['new_quality_score'] ?? '')) ?: null : null,
                    category: $update === 'category' && $newCategory ? WhatsappTemplates::normalizeCategory($newCategory) : null,
                ));

                return;
            default:
                $this->bump("wa_field_{$field}");
        }
    }

    /**
     * @param  array<string, mixed>  $m
     */
    private function waMessage(string $wabaId, string $phoneId, array $m, string $user, bool $inbound, ?string $profileName, bool $historical, ?string $origin): void
    {
        $id = self::str($m['id'] ?? null);
        if ($id === null) {
            $this->bump('wa_message_without_id');

            return;
        }
        $type = self::str($m['type'] ?? null) ?? 'unknown';
        $body = is_array($m[$type] ?? null) ? $m[$type] : [];
        $media = [];

        switch ($type) {
            case 'text':
                $content = ['type' => 'text', 'text' => self::str($body['body'] ?? null) ?? ''];
                break;
            case 'image':
            case 'video':
            case 'audio':
            case 'document':
            case 'sticker':
                $kind = $type === 'document' ? 'file' : $type;
                $mime = self::str($body['mime_type'] ?? null);
                $file = self::str($body['filename'] ?? null);
                $media[] = new MediaRef(0, $kind, null, self::str($body['id'] ?? null), $mime, $type === 'audio' && ($body['voice'] ?? false) === true, $file);
                $content = ['type' => 'media', 'text' => self::str($body['caption'] ?? null), 'attachments' => [self::attachment($kind, $mime, $file)]];
                break;
            case 'location':
                $lat = $body['latitude'] ?? null;
                $lng = $body['longitude'] ?? null;
                $label = implode(', ', array_filter([self::str($body['name'] ?? null), self::str($body['address'] ?? null)]));
                $content = is_numeric($lat) && is_numeric($lng)
                    ? ['type' => 'location', 'latitude' => (float) $lat, 'longitude' => (float) $lng, 'label' => $label !== '' ? $label : null]
                    : ['type' => 'unsupported', 'provider_type' => 'location', 'text' => null];
                break;
            case 'button':
                $content = ['type' => 'postback', 'title' => self::str($body['text'] ?? null) ?? '', 'payload' => self::str($body['payload'] ?? null) ?? self::str($body['text'] ?? null) ?? ''];
                break;
            case 'interactive':
                $it = self::str($body['type'] ?? null);
                $reply = $it !== null && is_array($body[$it] ?? null) ? $body[$it] : [];
                $content = ['type' => 'postback', 'title' => self::str($reply['title'] ?? null) ?? '', 'payload' => self::str($reply['id'] ?? null) ?? ''];
                break;
            case 'reaction':
                $this->bump('wa_reaction');

                return;
            default:
                $content = ['type' => 'unsupported', 'provider_type' => $type, 'text' => self::str($m['errors'][0]['title'] ?? null)];
        }

        $ref = is_array($m['referral'] ?? null) ? $m['referral'] : null;
        $this->push(ParsedEvent::MESSAGE, ChannelType::Whatsapp, $phoneId, $wabaId, "whatsapp:msg:{$id}", new InboundMessageData(
            externalUserId: $user,
            externalMessageId: $id,
            content: $content,
            occurredAt: self::time($m['timestamp'] ?? null),
            inbound: $inbound,
            origin: $origin,
            media: $media,
            replyToExternalId: self::str($m['context']['id'] ?? null),
            profileName: $profileName,
            referral: $ref ? ['source' => self::str($ref['source_type'] ?? null), 'type' => self::str($ref['media_type'] ?? null), 'ref' => self::str($ref['source_url'] ?? null) ?? self::str($ref['ctwa_clid'] ?? null), 'ad_id' => self::str($ref['source_id'] ?? null)] : null,
            historical: $historical,
        ));
    }

    /* --------------------------------- helpers --------------------------------- */

    /**
     * @param  InboundMessageData|InboundStatusData|InboundCommentData|InboundTemplateData|array<string, mixed>  $data
     */
    private function push(string $kind, ChannelType $type, string $accountId, ?string $parent, string $dedupeKey, InboundMessageData|InboundStatusData|InboundCommentData|InboundTemplateData|array $data, ?string $event = null): void
    {
        $this->out[] = new ParsedEvent($kind, $type, $accountId, $parent, $dedupeKey, $data, $event);
    }

    private function echoOrigin(?string $appId): string
    {
        if ($appId !== null && ($appId === $this->appId || $appId === $this->instagramAppId)) {
            return 'app';
        }

        return $appId === null || in_array($appId, self::PAGE_INBOX_APP_IDS, true) ? 'page_inbox' : 'other_app';
    }

    /**
     * @return array<string, mixed>
     */
    private static function attachment(string $kind, ?string $mime = null, ?string $fileName = null): array
    {
        return ['kind' => $kind, 'media_asset_id' => null, 'url' => null, 'mime_type' => $mime, 'file_name' => $fileName, 'size_bytes' => null, 'duration_sec' => null];
    }

    /**
     * @return array{source: ?string, type: ?string, ref: ?string, ad_id: ?string}|null
     */
    private static function referral(mixed $r): ?array
    {
        if (! is_array($r)) {
            return null;
        }

        return ['source' => self::str($r['source'] ?? null), 'type' => self::str($r['type'] ?? null), 'ref' => self::str($r['ref'] ?? null), 'ad_id' => self::str($r['ad_id'] ?? $r['ads_context_data']['ad_id'] ?? null)];
    }

    private function bump(string $reason): void
    {
        $this->ignored[$reason] = ($this->ignored[$reason] ?? 0) + 1;
    }

    /**
     * @return list<mixed>
     */
    private static function arr(mixed $v): array
    {
        return is_array($v) && array_is_list($v) ? $v : [];
    }

    private static function str(mixed $v): ?string
    {
        return match (true) {
            is_string($v) => $v,
            is_int($v), is_float($v) => (string) $v,
            default => null,
        };
    }

    /** Seconds or milliseconds epoch, or an ISO string. */
    private static function time(mixed $v): CarbonImmutable
    {
        if (is_numeric($v)) {
            $n = (float) $v;

            return $n < 1e12 ? CarbonImmutable::createFromTimestamp((int) $n, 'UTC') : CarbonImmutable::createFromTimestampMs((int) $n, 'UTC');
        }
        if (is_string($v) && $v !== '') {
            try {
                return CarbonImmutable::parse($v)->utc();
            } catch (\Throwable) {
            }
        }

        return CarbonImmutable::now('UTC');
    }
}
