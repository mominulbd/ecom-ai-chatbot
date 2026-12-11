<?php

declare(strict_types=1);

namespace App\Services\Couriers\Paperfly;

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
use App\Services\Couriers\Exceptions\CourierNotSupported;
use Illuminate\Http\Request;

/**
 * Paperfly — UNVERIFIED / NOT SUPPORTED: Paperfly shares its API only with merchants on request; no
 * public documentation exists (docs/research/12-courier-apis.md §Paperfly). Every call throws
 * CourierNotSupported until a merchant API spec is obtained.
 */
class PaperflyGateway extends AbstractGateway
{
    public function code(): CourierCode
    {
        return CourierCode::Paperfly;
    }

    public function testConnection(CourierAccount $account): ConnectionResult
    {
        throw new CourierNotSupported('Paperfly', 'testConnection');
    }

    public function createConsignment(CourierAccount $account, ParcelRequest $parcel): ConsignmentResult
    {
        throw new CourierNotSupported('Paperfly', 'createConsignment');
    }

    public function track(CourierAccount $account, CourierConsignment $consignment): TrackResult
    {
        throw new CourierNotSupported('Paperfly', 'track');
    }

    public function parseWebhook(Request $request): ?WebhookUpdate
    {
        return null;
    }

    public function mapStatus(string $raw): ConsignmentStatus
    {
        return ConsignmentStatus::InTransit;
    }
}
