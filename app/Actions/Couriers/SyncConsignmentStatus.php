<?php

declare(strict_types=1);

namespace App\Actions\Couriers;

use App\Enums\Couriers\CourierAccountStatus;
use App\Enums\Couriers\CourierEventSource;
use App\Models\CourierAccount;
use App\Models\CourierConsignment;
use App\Services\Couriers\CourierManager;
use App\Services\Couriers\Exceptions\CourierAuthException;
use App\Services\Couriers\Exceptions\CourierException;

/**
 * Poll the courier for a consignment's status ("track"). Used by the scheduled poll and the Refresh
 * button. Courier failures are swallowed (returned unchanged) unless $throw is set.
 */
final class SyncConsignmentStatus
{
    public function __construct(private CourierManager $couriers, private ApplyConsignmentUpdate $apply) {}

    public function handle(CourierConsignment $consignment, bool $throw = false): CourierConsignment
    {
        if (! $consignment->consignment_id || $consignment->status->isFinal()) {
            return $consignment;
        }
        /** @var CourierAccount|null $account */
        $account = $consignment->account ?? CourierAccount::query()->where('courier', $consignment->courier->value)->first();
        if (! $account || ! $account->isUsable()) {
            return $consignment;
        }
        try {
            $r = $this->couriers->for($consignment->courier)->track($account, $consignment);
        } catch (CourierAuthException $e) {
            $account->forceFill(['status' => CourierAccountStatus::NeedsReauth, 'last_test_ok' => false, 'last_tested_at' => now(), 'last_test_error' => ($e->httpStatus ?? 401).' '.__('couriers.test.token_expired')])->save();
            if ($throw) {
                throw $e;
            }

            return $consignment;
        } catch (CourierException $e) {
            if ($throw) {
                throw $e;
            }

            return $consignment;
        }

        return $this->apply->handle($consignment, $r->status, $r->rawStatus, CourierEventSource::Poll, $r->message, $r->occurredAt, 'poll:'.($r->rawStatus ?? $r->status->value));
    }
}
