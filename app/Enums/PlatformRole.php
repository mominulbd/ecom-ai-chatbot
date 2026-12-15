<?php

declare(strict_types=1);

namespace App\Enums;

use App\Enums\Concerns\EnumHelpers;

/**
 * Platform (operator) admin roles: docs/01-product-plan-v2.md §6.2. Permissions per role live in config/admin_permissions.php.
 */
enum PlatformRole: string
{
    use EnumHelpers;

    case SuperAdmin = 'super_admin';
    case Support = 'support';
    case Billing = 'billing';
    case AiReviewer = 'ai_reviewer';
    case ContentManager = 'content_manager';
    case Engineer = 'engineer';
    case Auditor = 'auditor';
}
