<?php

declare(strict_types=1);

namespace App\Enums;

use App\Enums\Concerns\EnumHelpers;

enum DataDeletionSource: string
{
    use EnumHelpers;

    case MetaCallback = 'meta_callback';
    case MetaDeauthorize = 'meta_deauthorize';
    case TenantRequest = 'tenant_request';
}
