<?php

declare(strict_types=1);

namespace App\Enums\Couriers;

use App\Enums\Concerns\EnumHelpers;

/**
 * BDCourier success-rate tiers (Figma 96:11684):
 * 80%+ safe → auto-book · 50–79% caution → team call · 20–49% risky → advance delivery charge ·
 * <20% or 3+ refusals → hold for the owner. "new" = no courier history.
 */
enum RiskTier: string
{
    use EnumHelpers;

    case Safe = 'safe';
    case Caution = 'caution';
    case Risky = 'risky';
    case Hold = 'hold';
    case New = 'new';

    public function action(): string
    {
        return match ($this) {
            self::Safe => 'auto_book',
            self::Caution, self::New => 'team_call',
            self::Risky => 'advance_charge',
            self::Hold => 'hold',
        };
    }

    public function tone(): string
    {
        return match ($this) {
            self::Safe => 'success',
            self::Caution, self::New => 'warning',
            self::Risky, self::Hold => 'danger',
        };
    }

    /**
     * @param  int  $ownRefusals  parcels this customer refused with THIS merchant (returned orders)
     */
    public static function fromCounts(int $total, int $delivered, int $ownRefusals = 0, bool $newIsCaution = true): self
    {
        if ($ownRefusals >= 3) {
            return self::Hold;
        }
        if ($total === 0) {
            return $newIsCaution ? self::New : self::Safe;
        }
        $rate = (int) round($delivered * 100 / $total);

        return match (true) {
            $rate < 20 => self::Hold,
            $rate < 50 => self::Risky,
            $rate < 80 => self::Caution,
            default => self::Safe,
        };
    }
}
