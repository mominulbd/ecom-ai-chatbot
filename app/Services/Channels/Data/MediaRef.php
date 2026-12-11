<?php

declare(strict_types=1);

namespace App\Services\Channels\Data;

/**
 * Media attached to an inbound message. Meta CDN URLs expire; WhatsApp gives only a media id.
 */
final readonly class MediaRef
{
    public function __construct(
        /** Index into content.attachments. */
        public int $index,
        /** image | audio | video | file | sticker */
        public string $kind,
        /** Direct (expiring) CDN URL (Messenger / Instagram). */
        public ?string $url = null,
        /** WhatsApp media id (resolve + download with the business token). */
        public ?string $providerMediaId = null,
        public ?string $mimeType = null,
        /** Voice note: transcribe after download. */
        public bool $voice = false,
        public ?string $fileName = null,
    ) {}
}
