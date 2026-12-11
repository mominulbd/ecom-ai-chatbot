<?php

declare(strict_types=1);

namespace App\Services\Channels\Data;

use Carbon\CarbonImmutable;

/**
 * One normalized comment event (contract input of App\Actions\Channels\RecordInboundComment).
 */
final readonly class InboundCommentData
{
    public function __construct(
        /** add | edit | remove | hide | unhide */
        public string $verb,
        public string $commentId,
        public string $postId,
        public string $authorId,
        public string $authorName,
        public string $text,
        public CarbonImmutable $occurredAt,
        public ?string $parentCommentId = null,
        /** Authored by the account itself (our replies or an admin in Meta's UI). */
        public bool $isOwn = false,
        public bool $live = false,
        public ?string $permalink = null,
        public ?string $attachmentUrl = null,
        public ?string $mediaProductType = null,
        public ?string $postPreview = null,
        public ?string $postThumbnailUrl = null,
    ) {}
}
