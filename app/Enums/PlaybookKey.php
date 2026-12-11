<?php

declare(strict_types=1);

namespace App\Enums;

use App\Enums\Concerns\EnumHelpers;

enum PlaybookKey: string
{
    use EnumHelpers;

    case Welcome = 'welcome';
    case CommentReplyDm = 'comment_reply_dm';
}
