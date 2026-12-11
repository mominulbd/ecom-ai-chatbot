<?php

declare(strict_types=1);

namespace App\Services\Channels\Data;

use App\Enums\ChannelType;

/**
 * One normalized item of a raw webhook body, with its routing key (which connected account it belongs to).
 */
final readonly class ParsedEvent
{
    public const string MESSAGE = 'message';

    public const string STATUS = 'status';

    public const string COMMENT = 'comment';

    public const string TEMPLATE = 'template';

    public const string ACCOUNT = 'account';

    /**
     * @param  InboundMessageData|InboundStatusData|InboundCommentData|InboundTemplateData|array<string, mixed>  $data  account events carry an array
     */
    public function __construct(
        public string $kind,
        public ChannelType $channelType,
        /** Page id / IG account id / WA phone_number_id (WABA id for template events). */
        public string $accountId,
        public ?string $parentAccountId,
        public string $dedupeKey,
        public InboundMessageData|InboundStatusData|InboundCommentData|InboundTemplateData|array $data,
        /** Account events: wa_quality_update | wa_name_update | wa_account_update | wa_partner_removed | ... */
        public ?string $event = null,
    ) {}
}
