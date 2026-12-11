<?php

declare(strict_types=1);

namespace App\Actions\Couriers;

use App\Enums\Couriers\ConsignmentStatus;
use App\Enums\Couriers\CourierEventSource;
use App\Exceptions\DomainException;
use App\Models\CourierAccount;
use App\Models\CourierConsignment;
use App\Models\User;
use App\Services\Couriers\CourierManager;
use App\Services\Couriers\Exceptions\CourierException;
use App\Support\Audit;

/**
 * Cancel a booked parcel before pickup. Couriers without a cancel API (Steadfast) answer
 * COURIER_NOT_SUPPORTED: cancel it in the courier panel, then the webhook/poll updates us.
 */
final class CancelConsignment
{
    public function __construct(private CourierManager $couriers, private ApplyConsignmentUpdate $apply) {}

    public function handle(CourierConsignment $consignment, ?User $actor, ?string $reason = null): CourierConsignment
    {
        if ($consignment->status->isFinal() || $consignment->status->isPickedUp()) {
            throw DomainException::make('CONSIGNMENT_NOT_CANCELLABLE', __('couriers.errors.not_cancellable'), 409);
        }
        if ($consignment->consignment_id) {
            /** @var CourierAccount|null $account */
            $account = $consignment->account ?? CourierAccount::query()->where('courier', $consignment->courier->value)->first();
            if (! $account) {
                throw DomainException::make('COURIER_NOT_CONNECTED', __('couriers.errors.not_connected', ['courier' => $consignment->courier->label()]), 422);
            }
            try {
                $this->couriers->for($consignment->courier)->cancel($account, $consignment);
            } catch (CourierException $e) {
                throw DomainException::make($e->errorCode === 'COURIER_NOT_SUPPORTED' ? 'COURIER_NOT_SUPPORTED' : 'COURIER_CANCEL_FAILED',
                    $e->errorCode === 'COURIER_NOT_SUPPORTED' ? __('couriers.errors.cancel_unsupported', ['courier' => $consignment->courier->label()]) : $e->getMessage(), 422);
            }
        }
        $consignment = $this->apply->handle($consignment, ConsignmentStatus::Cancelled, 'cancelled', CourierEventSource::Manual, $reason, now(), 'cancel');
        Audit::record('courier.cancelled', $consignment, ['courier' => $consignment->courier->value], reason: $reason);

        return $consignment;
    }
}
