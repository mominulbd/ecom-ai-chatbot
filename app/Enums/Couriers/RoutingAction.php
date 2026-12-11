<?php

declare(strict_types=1);

namespace App\Enums\Couriers;

use App\Enums\Concerns\EnumHelpers;

enum RoutingAction: string
{
    use EnumHelpers;

    case Book = 'book';                       // book with `courier`
    case AdvanceThenBook = 'advance_then_book'; // collect the delivery charge first, then book
    case TeamCall = 'team_call';              // team confirms by phone before booking
    case Hold = 'hold';                       // hold for the owner
}
