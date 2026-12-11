<?php

declare(strict_types=1);

namespace App\Actions\Couriers;

use App\Enums\Couriers\CourierAccountStatus;
use App\Enums\Couriers\CourierCode;
use App\Enums\Couriers\CourierZone;
use App\Models\CourierAccount;
use App\Models\CourierRate;
use App\Services\Couriers\BDCourier\BdCourierClient;
use App\Services\Couriers\CourierManager;
use App\Services\Couriers\Exceptions\CourierAuthException;
use App\Services\Couriers\Exceptions\CourierException;
use App\Support\Audit;

/**
 * Runs the courier's connection test and stores the result on the account ("শেষ টেস্ট" line):
 * success → connected (+ balance / store / synced rates); 401 → needs_reauth; other errors → error.
 * Never throws for courier failures; inspect `last_test_ok` / `last_test_error`.
 */
final class TestCourierConnection
{
    public function __construct(private CourierManager $couriers, private BdCourierClient $bdcourier) {}

    public function handle(CourierAccount $account): CourierAccount
    {
        try {
            if ($account->courier === CourierCode::BdCourier) {
                $plan = $this->bdcourier->plan((string) $account->credential('api_key'));
                $settings = $account->settings ?? [];
                $settings['plan'] = $plan;
                $account->settings = $settings;
                $this->passed($account, $this->bdcourier->lastLatencyMs);
            } else {
                $result = $this->couriers->for($account->courier)->testConnection($account);
                $account->fill(array_filter([
                    'balance_minor' => $result->balanceMinor,
                    'store_id' => $account->store_id ?: $result->storeId,
                    'store_name' => $result->storeName ?: $account->store_name,
                ], fn ($v) => $v !== null));
                if ($result->stores !== []) {
                    $settings = $account->settings ?? [];
                    $settings['stores'] = $result->stores;
                    $account->settings = $settings;
                }
                foreach ($result->rates as $zone => $charge) {
                    if (CourierZone::tryFrom((string) $zone)) {
                        CourierRate::query()->updateOrCreate(
                            ['courier' => $account->courier->value, 'zone' => $zone],
                            ['charge_minor' => $charge, 'synced_at' => now()],
                        );
                    }
                }
                $this->passed($account, $result->latencyMs);
            }
        } catch (CourierAuthException $e) {
            $this->failed($account, CourierAccountStatus::NeedsReauth, ($e->httpStatus ?? 401).' '.__('couriers.test.token_expired'));
        } catch (CourierException $e) {
            $this->failed($account, $e->errorCode === 'COURIER_NOT_SUPPORTED' ? $account->status : CourierAccountStatus::Error, mb_substr($e->getMessage(), 0, 240));
        }

        $account->save();
        Audit::record('courier.tested', $account, ['courier' => $account->courier->value, 'ok' => $account->last_test_ok]);

        return $account;
    }

    private function passed(CourierAccount $account, int $latency): void
    {
        $account->forceFill([
            'status' => CourierAccountStatus::Connected,
            'last_tested_at' => now(),
            'last_test_ok' => true,
            'last_test_latency_ms' => $latency,
            'last_test_error' => null,
        ]);
    }

    private function failed(CourierAccount $account, CourierAccountStatus $status, string $error): void
    {
        $account->forceFill([
            'status' => $status,
            'last_tested_at' => now(),
            'last_test_ok' => false,
            'last_test_latency_ms' => null,
            'last_test_error' => $error,
        ]);
    }
}
