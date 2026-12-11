<?php

declare(strict_types=1);

namespace App\Services\Couriers\Steadfast;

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
use App\Services\Couriers\Exceptions\CourierAuthException;
use App\Services\Couriers\Exceptions\CourierException;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

/**
 * Steadfast Courier (Packzy) merchant API — base https://portal.packzy.com/api/v1,
 * headers `Api-Key` + `Secret-Key`. See docs/research/12-courier-apis.md §Steadfast.
 *
 * Credentials: api_key, secret_key. Webhooks: Bearer token configured in the Steadfast panel
 * (we issue it per account, see CourierAccount::rotateWebhookSecret()).
 */
class SteadfastGateway extends AbstractGateway
{
    public function code(): CourierCode
    {
        return CourierCode::Steadfast;
    }

    protected function api(CourierAccount $account): PendingRequest
    {
        $key = (string) $account->credential('api_key');
        $secret = (string) $account->credential('secret_key');
        if ($key === '' || $secret === '') {
            throw new CourierAuthException(__('couriers.errors.missing_credentials'));
        }

        return $this->client()
            ->baseUrl(rtrim((string) config('couriers.steadfast.base_url'), '/'))
            ->withHeaders(['Api-Key' => $key, 'Secret-Key' => $secret]);
    }

    public function testConnection(CourierAccount $account): ConnectionResult
    {
        $json = $this->send($this->api($account), 'GET', '/get_balance');
        if ((int) ($json['status'] ?? 200) !== 200) {
            throw new CourierException($json['message'] ?? __('couriers.errors.unexpected'));
        }

        return new ConnectionResult(
            ok: true,
            latencyMs: $this->lastLatencyMs,
            balanceMinor: self::toMinor($json['current_balance'] ?? null),
            storeName: $account->store_name,
        );
    }

    public function createConsignment(CourierAccount $account, ParcelRequest $parcel): ConsignmentResult
    {
        $payload = array_filter([
            'invoice' => $parcel->invoice,
            'recipient_name' => mb_substr($parcel->recipientName, 0, 100),
            'recipient_phone' => $parcel->recipientPhone,
            'recipient_address' => mb_substr($parcel->recipientAddress, 0, 250),
            'cod_amount' => $parcel->codTaka(),
            'note' => $parcel->note,
            'item_description' => $parcel->itemDescription,
            'total_lot' => $parcel->quantity,
            'delivery_type' => $parcel->deliveryType === 'point' ? 1 : 0,
        ], fn ($v) => $v !== null && $v !== '');
        $payload['cod_amount'] = $parcel->codTaka();

        $json = $this->send($this->api($account), 'POST', '/create_order', $payload);
        $c = $json['consignment'] ?? null;
        if ((int) ($json['status'] ?? 0) !== 200 || ! is_array($c) || empty($c['consignment_id'])) {
            throw new CourierException($this->firstError($json) ?? __('couriers.errors.booking_failed', ['courier' => 'Steadfast']), 'COURIER_VALIDATION', 422);
        }

        $raw = (string) ($c['status'] ?? 'in_review');

        return new ConsignmentResult(
            consignmentId: (string) $c['consignment_id'],
            status: ConsignmentStatus::Booked,
            trackingCode: isset($c['tracking_code']) ? (string) $c['tracking_code'] : null,
            rawStatus: $raw,
            raw: array_intersect_key($c, array_flip(['consignment_id', 'invoice', 'tracking_code', 'status', 'cod_amount', 'created_at'])),
        );
    }

    public function track(CourierAccount $account, CourierConsignment $consignment): TrackResult
    {
        $json = $this->send($this->api($account), 'GET', '/status_by_cid/'.rawurlencode((string) $consignment->consignment_id));
        $raw = (string) ($json['delivery_status'] ?? 'unknown');

        return new TrackResult($this->mapStatus($raw), $raw);
    }

    public function parseWebhook(Request $request): ?WebhookUpdate
    {
        $type = (string) $request->input('notification_type', 'delivery_status');
        $cid = $request->input('consignment_id');
        $invoice = $request->input('invoice');
        $at = $request->input('updated_at') ? Carbon::parse((string) $request->input('updated_at')) : null;

        if ($type === 'tracking_update') {
            return new WebhookUpdate(
                consignmentId: $cid !== null ? (string) $cid : null,
                invoice: $invoice !== null ? (string) $invoice : null,
                status: null,
                message: $request->input('tracking_message'),
                occurredAt: $at,
            );
        }

        $raw = (string) ($request->input('status') ?? $request->input('delivery_status') ?? '');
        if ($raw === '' && $cid === null) {
            return null;
        }

        return new WebhookUpdate(
            consignmentId: $cid !== null ? (string) $cid : null,
            invoice: $invoice !== null ? (string) $invoice : null,
            status: $this->mapStatus($raw),
            rawStatus: $raw,
            message: $request->input('tracking_message'),
            occurredAt: $at,
            deliveryChargeMinor: self::toMinor($request->input('delivery_charge')),
        );
    }

    /**
     * Steadfast delivery_status values: pending, in_review, hold, delivered, partial_delivered, cancelled,
     * unknown and the *_approval_pending variants (final status waiting for Steadfast approval).
     */
    public function mapStatus(string $raw): ConsignmentStatus
    {
        $s = strtolower(str_replace([' ', '-'], '_', trim($raw)));

        return match (true) {
            // Final status awaiting Steadfast approval: don't settle the order yet.
            str_ends_with($s, '_approval_pending') => ConsignmentStatus::OutForDelivery,
            $s === 'in_review' => ConsignmentStatus::Booked,
            $s === 'pending' => ConsignmentStatus::InTransit,
            $s === 'hold' => ConsignmentStatus::Hold,
            str_starts_with($s, 'partial_delivered') => ConsignmentStatus::PartialDelivered,
            str_starts_with($s, 'delivered') => ConsignmentStatus::Delivered,
            str_starts_with($s, 'cancelled') => ConsignmentStatus::Returned,
            default => ConsignmentStatus::InTransit,
        };
    }

    /**
     * @param  array<string, mixed>  $json
     */
    private function firstError(array $json): ?string
    {
        if (isset($json['errors']) && is_array($json['errors'])) {
            $first = collect($json['errors'])->flatten()->first();

            return is_string($first) ? $first : null;
        }

        return is_string($json['message'] ?? null) ? $json['message'] : null;
    }
}
