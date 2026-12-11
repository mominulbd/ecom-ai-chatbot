<?php

declare(strict_types=1);

namespace App\Enums;

use App\Enums\Concerns\EnumHelpers;

enum WaTemplateStatus: string
{
    use EnumHelpers;

    case Pending = 'PENDING';
    case Approved = 'APPROVED';
    case Rejected = 'REJECTED';
    case Paused = 'PAUSED';
    case Disabled = 'DISABLED';
    case Flagged = 'FLAGGED';
    case InAppeal = 'IN_APPEAL';
    case PendingDeletion = 'PENDING_DELETION';
    case Deleted = 'DELETED';
    case Archived = 'ARCHIVED';
    case LimitExceeded = 'LIMIT_EXCEEDED';
}
