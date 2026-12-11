<?php

declare(strict_types=1);

namespace App\Enums;

use App\Enums\Concerns\EnumHelpers;

enum ChannelType: string
{
    use EnumHelpers;

    case Messenger = 'messenger';
    case Instagram = 'instagram';
    case Whatsapp = 'whatsapp';
    case FbComments = 'fb_comments';
    /** TikTok Business account (comments via Accounts API; DMs via Business Messaging API). Owned by the TikTok domain. */
    case Tiktok = 'tiktok';
}
