<?php

declare(strict_types=1);

namespace App\Actions\Couriers;

use App\Enums\Couriers\CourierAccountStatus;
use App\Enums\Couriers\CourierCode;
use App\Enums\Couriers\RiskTier;
use App\Enums\OrderStatus;
use App\Exceptions\DomainException;
use App\Models\Contact;
use App\Models\CourierAccount;
use App\Models\CourierSetting;
use App\Models\CustomerRiskCheck;
use App\Models\Order;
use App\Services\Couriers\BDCourier\BdCourierClient;
use App\Services\Couriers\Exceptions\CourierAuthException;
use App\Services\Couriers\Exceptions\CourierException;
use App\Support\Phone;

/**
 * Courier-history risk check for a customer phone (BDCourier), cached per phone for 24 h.
 *
 * Tiers: 80%+ safe (auto-book) · 50–79% caution (team call) · 20–49% risky (advance delivery charge) ·
 * <20% or 3+ refusals with this merchant → hold for the owner. No history → "new" (caution) when the
 * workspace's "new customer = caution" option is on, else safe.
 */
final class CheckCustomerRisk
{
    public function __construct(private BdCourierClient $client) {}

    public function handle(Contact|string $subject, bool $refresh = false): CustomerRiskCheck
    {
        $contact = $subject instanceof Contact ? $subject : null;
        $phone = Phone::normalizeBd($contact ? $contact->phone : $subject);
        if ($phone === null) {
            throw DomainException::make('INVALID_PHONE', __('couriers.errors.invalid_phone'), 422, ['phone' => [__('couriers.errors.invalid_phone')]]);
        }

        /** @var CustomerRiskCheck|null $cached */
        $cached = CustomerRiskCheck::query()->where('phone', $phone)->where('provider', 'bdcourier')->first();
        if ($cached && ! $refresh && $cached->isFresh()) {
            if ($contact && ! $cached->contact_id) {
                $cached->forceFill(['contact_id' => $contact->id])->save();
            }

            return $cached;
        }

        $settings = CourierSetting::current();
        $key = $this->apiKey();
        try {
            $result = $this->client->check($key, (string) Phone::toLocal($phone));
        } catch (CourierAuthException) {
            CourierAccount::query()->where('courier', CourierCode::BdCourier->value)->update(['status' => CourierAccountStatus::NeedsReauth->value]);
            throw DomainException::make('RISK_PROVIDER_AUTH', __('couriers.errors.bdcourier_auth'), 424);
        } catch (CourierException $e) {
            if ($cached) {
                return $cached; // stale but better than nothing
            }
            throw DomainException::make($e->errorCode === 'RISK_QUOTA_EXCEEDED' ? 'RISK_QUOTA_EXCEEDED' : 'RISK_PROVIDER_UNAVAILABLE', $e->getMessage(), $e->httpStatus === 429 ? 429 : 503);
        }

        $refusals = Order::query()->where('customer_phone', $phone)->where('status', OrderStatus::Returned->value)->count();
        $s = $result['summary'];
        $tier = RiskTier::fromCounts($s['total'], $s['delivered'], $refusals, $settings->new_customer_caution);
        $contactId = $contact->id ?? $cached->contact_id ?? Contact::query()->where('phone', $phone)->value('id');

        /** @var CustomerRiskCheck $check */
        $check = CustomerRiskCheck::query()->updateOrCreate(
            ['phone' => $phone, 'provider' => 'bdcourier'],
            [
                'contact_id' => $contactId,
                'total_parcels' => $s['total'],
                'delivered_parcels' => $s['delivered'],
                'cancelled_parcels' => $s['cancelled'],
                'success_rate' => $s['rate'],
                'tier' => $tier,
                'couriers' => $result['couriers'],
                'raw' => $result['raw'] + ['own_refusals' => $refusals],
                'checked_at' => now(),
                'expires_at' => now()->addHours((int) config('couriers.bdcourier.cache_hours', 24)),
            ],
        );
        $this->countUsage();

        return $check;
    }

    /** The workspace's own BDCourier key, else the platform key. */
    private function apiKey(): string
    {
        /** @var CourierAccount|null $acc */
        $acc = CourierAccount::query()->where('courier', CourierCode::BdCourier->value)->first();
        $key = (string) ($acc?->credential('api_key') ?: config('couriers.bdcourier.api_key'));
        if ($key === '') {
            throw DomainException::make('RISK_PROVIDER_NOT_CONNECTED', __('couriers.errors.bdcourier_not_connected'), 424);
        }

        return $key;
    }

    private function countUsage(): void
    {
        /** @var CourierAccount|null $acc */
        $acc = CourierAccount::query()->where('courier', CourierCode::BdCourier->value)->first();
        if (! $acc) {
            return;
        }
        $settings = $acc->settings ?? [];
        $month = now()->format('Y-m');
        $usage = ($settings['usage'] ?? []);
        $usage[$month] = (int) ($usage[$month] ?? 0) + 1;
        $settings['usage'] = array_slice($usage, -6, null, true);
        $acc->settings = $settings;
        $acc->save();
    }
}
