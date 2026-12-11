<?php

declare(strict_types=1);

namespace App\Services\Meta\Data;

use App\Models\Channel;
use App\Services\Meta\Exceptions\ChannelNeedsReauth;
use App\Services\Meta\Exceptions\MetaErrorKind;

/**
 * Decrypted credentials of one channel row. Never serialize or log this object.
 */
final readonly class ChannelCredentials
{
    public function __construct(
        /** Page token (messenger, fb_comments) / IG user token (instagram) / business token (whatsapp). */
        public string $accessToken,
        /** Page id / IG professional account id / WA phone_number_id. */
        public string $externalId,
        /** WABA id for WhatsApp. */
        public ?string $externalParentId = null,
    ) {}

    public static function fromChannel(Channel $channel): self
    {
        $token = $channel->access_token;
        if (! is_string($token) || $token === '') {
            throw ChannelNeedsReauth::of(MetaErrorKind::TokenInvalid, 'The channel has no usable access token');
        }

        return new self($token, (string) $channel->external_id, $channel->external_parent_id);
    }

    public function __debugInfo(): array
    {
        return ['externalId' => $this->externalId, 'externalParentId' => $this->externalParentId];
    }
}
