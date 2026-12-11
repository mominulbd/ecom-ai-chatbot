<?php

declare(strict_types=1);

namespace App\Enums;

use App\Enums\Concerns\EnumHelpers;

enum WebhookProvider: string
{
    use EnumHelpers;

    case MetaPage = 'meta_page';
    case MetaInstagram = 'meta_instagram';
    case MetaWhatsapp = 'meta_whatsapp';
    case Tiktok = 'tiktok';
}
