<?php

declare(strict_types=1);

namespace App\Models;

use Carbon\CarbonImmutable;

/**
 * Promo / launch discount code (platform table).
 *
 * @property string $id
 * @property string $code
 * @property int|null $percent_off
 * @property int|null $amount_off_minor
 * @property string $applies_to any|plan|topup
 * @property CarbonImmutable|null $starts_at
 * @property CarbonImmutable|null $ends_at
 * @property int|null $max_redemptions
 * @property int $redemptions
 * @property bool $is_active
 */
class Coupon extends BaseModel
{
    protected function casts(): array
    {
        return [
            'percent_off' => 'integer',
            'amount_off_minor' => 'integer',
            'starts_at' => 'datetime',
            'ends_at' => 'datetime',
            'max_redemptions' => 'integer',
            'redemptions' => 'integer',
            'is_active' => 'boolean',
        ];
    }

    public static function findUsable(string $code, string $purpose): ?self
    {
        $coupon = self::query()->whereRaw('upper(code) = ?', [mb_strtoupper(trim($code))])->first();

        if ($coupon === null || ! $coupon->is_active) {
            return null;
        }

        if (($coupon->starts_at && $coupon->starts_at->isFuture()) || ($coupon->ends_at && $coupon->ends_at->isPast())) {
            return null;
        }

        if ($coupon->max_redemptions !== null && $coupon->redemptions >= $coupon->max_redemptions) {
            return null;
        }

        return in_array($coupon->applies_to, ['any', $purpose], true) ? $coupon : null;
    }

    public function discountFor(int $amountMinor): int
    {
        $off = $this->percent_off !== null
            ? intdiv($amountMinor * $this->percent_off, 100)
            : (int) $this->amount_off_minor;

        return max(0, min($amountMinor, $off));
    }
}
