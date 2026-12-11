<?php

declare(strict_types=1);

namespace App\Services\Meta;

use App\Enums\ChannelType;
use App\Services\Meta\Adapters\ChannelAdapter;
use App\Services\Meta\Adapters\FacebookCommentsAdapter;
use App\Services\Meta\Adapters\InstagramAdapter;
use App\Services\Meta\Adapters\MessengerAdapter;
use App\Services\Meta\Adapters\WhatsappAdapter;
use App\Services\TikTok\TikTokAdapter;

/**
 * Entry point: `app(MetaChannels::class)->adapter(ChannelType::Messenger)->sendText(...)`.
 */
class MetaChannels
{
    public function __construct(public readonly GraphClient $graph, public readonly MetaOAuth $oauth) {}

    public function adapter(ChannelType $type): ChannelAdapter
    {
        return match ($type) {
            ChannelType::Messenger => new MessengerAdapter($this->graph),
            ChannelType::Instagram => new InstagramAdapter($this->graph),
            ChannelType::Whatsapp => new WhatsappAdapter($this->graph),
            ChannelType::FbComments => new FacebookCommentsAdapter($this->graph),
            // TikTok (TIKTOK domain) implements the same contract; Channel-aware variants refresh its 24 h token.
            ChannelType::Tiktok => app(TikTokAdapter::class),
        };
    }

    public function messenger(): MessengerAdapter
    {
        return new MessengerAdapter($this->graph);
    }

    public function instagram(): InstagramAdapter
    {
        return new InstagramAdapter($this->graph);
    }

    public function whatsapp(): WhatsappAdapter
    {
        return new WhatsappAdapter($this->graph);
    }

    public function fbComments(): FacebookCommentsAdapter
    {
        return new FacebookCommentsAdapter($this->graph);
    }
}
