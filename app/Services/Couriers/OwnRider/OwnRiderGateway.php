<?php

declare(strict_types=1);

namespace App\Services\Couriers\OwnRider;

use App\Enums\Couriers\ConsignmentStatus;
use App\Enums\Couriers\CourierCode;
use App\Models\CourierAccount;
use App\Models\CourierConsignment;
use App\Services\Couriers\AbstractGateway;
use App\Services\Couriers\Data\ConnectionResult;
use App\Services\Couriers\Data\ConsignmentResult;
use App\Services\Couriers\Data\ParcelRequest;
use App\Services\Couriers\Data\TrackResult;
use App\Services\Couriers\Data\WebhookUpdate;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

/**
 * The merchant's own delivery rider: no API. Booking creates a local consignment (OWN-XXXXXX) and the
 * team updates its status by hand.
 */
class OwnRiderGateway extends AbstractGateway
{
    public function code(): CourierCode
    {
        return CourierCode::OwnRider;
    }

    public function testConnection(CourierAccount $account): ConnectionResult
    {
        return new ConnectionResult(ok: true, latencyMs: 0);
    }

    public function createConsignment(CourierAccount $account, ParcelRequest $parcel): ConsignmentResult
    {
        $id = 'OWN-'.Str::upper(Str::random(8));

        return new ConsignmentResult($id, ConsignmentStatus::Booked, $id, 'booked');
    }

    public function track(CourierAccount $account, CourierConsignment $consignment): TrackResult
    {
        return new TrackResult($consignment->status, $consignment->raw_status);
    }

    public function cancel(CourierAccount $account, CourierConsignment $consignment): void {}

    public function parseWebhook(Request $request): ?WebhookUpdate
    {
        return null;
    }

    public function mapStatus(string $raw): ConsignmentStatus
    {
        return ConsignmentStatus::tryFrom($raw) ?? ConsignmentStatus::InTransit;
    }
}
