<?php

declare(strict_types=1);

namespace App\Enums;

use App\Enums\Concerns\EnumHelpers;

/** Why a variant's on-hand or reserved stock changed (stock_movements.reason). */
enum StockMovementReason: string
{
    use EnumHelpers;

    case Restock = 'restock';       // new shipment (নতুন চালান)
    case Return = 'return';         // customer return received
    case Damage = 'damage';         // written off
    case Correction = 'correction'; // stock count fix
    case Reserved = 'reserved';     // order confirmed
    case Released = 'released';     // confirmed order cancelled
    case Sale = 'sale';             // order shipped
    case Import = 'import';         // CSV import
    case Initial = 'initial';       // product created

    /**
     * Reasons a person may pick in the adjust-stock drawer.
     *
     * @return list<self>
     */
    public static function manual(): array
    {
        return [self::Restock, self::Return, self::Damage, self::Correction];
    }
}
