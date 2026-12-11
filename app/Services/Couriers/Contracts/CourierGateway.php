<?php

declare(strict_types=1);

namespace App\Services\Couriers\Contracts;

use App\Enums\Couriers\ConsignmentStatus;
use App\Enums\Couriers\CourierCode;
use App\Models\CourierAccount;
use App\Models\CourierConsignment;
use App\Services\Couriers\Data\ConnectionResult;
use App\Services\Couriers\Data\ConsignmentResult;
use App\Services\Couriers\Data\ParcelRequest;
use App\Services\Couriers\Data\Quote;
use App\Services\Couriers\Data\TrackResult;
use App\Services\Couriers\Data\WebhookUpdate;
use Illuminate\Http\Request;

/**
 * One courier API. Implementations throw:
 *  - CourierAuthException on 401/403 / expired tokens (the account is then marked needs_reauth),
 *  - CourierNotSupported when the courier has no API for the operation,
 *  - CourierException for any other failure (message is safe to show; never contains secrets).
 */
interface CourierGateway
{
    public function code(): CourierCode;

    /** Verify credentials (and refresh tokens). Returns latency, balance, store info and synced rates. */
    public function testConnection(CourierAccount $account): ConnectionResult;

    /** Delivery charge for a parcel, or null when the courier has no rate API (use the stored rate card). */
    public function quote(CourierAccount $account, ParcelRequest $parcel): ?Quote;

    public function createConsignment(CourierAccount $account, ParcelRequest $parcel): ConsignmentResult;

    public function track(CourierAccount $account, CourierConsignment $consignment): TrackResult;

    public function cancel(CourierAccount $account, CourierConsignment $consignment): void;

    /**
     * Parse an inbound webhook. Returns null for pings / events we ignore.
     */
    public function parseWebhook(Request $request): ?WebhookUpdate;

    public function mapStatus(string $raw): ConsignmentStatus;
}
