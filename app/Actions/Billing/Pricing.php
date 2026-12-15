<?php

declare(strict_types=1);

namespace App\Actions\Billing;

use App\Enums\Billing\BillingCycle;
use App\Exceptions\DomainException;
use App\Models\Coupon;
use App\Models\Plan;
use App\Support\Platform\PlatformSetting;

/**
 * Prices a checkout (VAT inclusive) and splits VAT for invoices.
 */
final class Pricing
{
    /**
     * @param  array{purpose: string, plan_key?: string|null, billing_cycle?: string|null, credits?: int|null, coupon?: string|null}  $data
     * @return array{purpose: string, plan: Plan|null, cycle: BillingCycle|null, credits: int|null, list_minor: int, discount_minor: int, total_minor: int, subtotal_minor: int, vat_minor: int, coupon: Coupon|null, coupon_status: string|null, description: string}
     */
    public function quote(array $data): array
    {
        $purpose = $data['purpose'];
        $plan = null;
        $cycle = null;
        $credits = null;

        if ($purpose === 'plan') {
            $plan = Plan::query()->where('key', $data['plan_key'] ?? '')->where('is_active', true)->first();
            if ($plan === null || $plan->isFree()) {
                throw DomainException::make('PLAN_NOT_PURCHASABLE', __('billing.errors.plan_not_purchasable'), 422);
            }
            $cycle = BillingCycle::tryFrom((string) ($data['billing_cycle'] ?? 'monthly')) ?? BillingCycle::Monthly;
            $list = $cycle === BillingCycle::Annual ? (int) ($plan->annual_price_minor ?? $plan->price_minor * 10) : $plan->price_minor;
            $description = $plan->name.' · '.__('billing.cycle.'.$cycle->value);
        } else {
            $pack = collect(config()->array('billing.topup_packs'))->firstWhere('credits', (int) ($data['credits'] ?? 0));
            if ($pack === null) {
                throw DomainException::make('INVALID_TOPUP_PACK', __('billing.errors.invalid_pack'), 422);
            }
            $credits = (int) $pack['credits'];
            $list = (int) $pack['price_minor'];
            $description = __('billing.topup.line', ['count' => number_format($credits)]);
        }

        $coupon = null;
        $couponStatus = null;
        $discount = 0;

        if (! empty($data['coupon'])) {
            $coupon = Coupon::findUsable((string) $data['coupon'], $purpose);
            $couponStatus = $coupon ? 'applied' : 'invalid';
            $discount = $coupon?->discountFor($list) ?? 0;
        }

        $total = max(0, $list - $discount);
        [$subtotal, $vat] = self::splitVat($total);

        return [
            'purpose' => $purpose,
            'plan' => $plan,
            'cycle' => $cycle,
            'credits' => $credits,
            'list_minor' => $list,
            'discount_minor' => $discount,
            'total_minor' => $total,
            'subtotal_minor' => $subtotal,
            'vat_minor' => $vat,
            'coupon' => $coupon,
            'coupon_status' => $couponStatus,
            'description' => $description,
        ];
    }

    /**
     * VAT rate in basis points: Admin → Platform settings `vat.rate_percent`, else config('billing.vat_rate_bp').
     */
    public static function vatRateBp(): int
    {
        $percent = PlatformSetting::get('vat.rate_percent', (int) config('billing.vat_rate_bp', 1500) / 100);

        return (int) round((float) $percent * 100);
    }

    /**
     * Seller block printed on invoices, with the BIN from Admin → Platform settings (`invoice.seller_bin`).
     *
     * @return array<string, mixed>
     */
    public static function seller(): array
    {
        $seller = (array) config('billing.seller');
        $seller['bin'] = PlatformSetting::get('invoice.seller_bin', $seller['bin'] ?? null);

        return $seller;
    }

    /**
     * VAT-inclusive total → [excl. VAT, VAT].
     *
     * @return array{0: int, 1: int}
     */
    public static function splitVat(int $totalMinor, ?int $rateBp = null): array
    {
        $rate = $rateBp ?? self::vatRateBp();
        $subtotal = (int) round($totalMinor * 10000 / (10000 + $rate));

        return [$subtotal, $totalMinor - $subtotal];
    }
}
