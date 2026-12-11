<?php

declare(strict_types=1);

use App\Enums\ChannelType;
use App\Services\Meta\Adapters\ChannelAdapter;
use App\Services\Meta\MetaChannels;
use App\Services\TikTok\TikTokAdapter;

it('routes tiktok channels to the TikTok adapter', function (): void {
    $adapter = app(MetaChannels::class)->adapter(ChannelType::Tiktok);

    expect($adapter)->toBeInstanceOf(TikTokAdapter::class)->toBeInstanceOf(ChannelAdapter::class)
        ->and($adapter->type())->toBe(ChannelType::Tiktok);
});
