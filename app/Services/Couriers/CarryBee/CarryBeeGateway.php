<?php

declare(strict_types=1);

namespace App\Services\Couriers\CarryBee;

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
use Illuminate\Support\Str;

/**
 * CarryBee merchant API — UNVERIFIED: no public docs; reconstructed from CarryBee's WordPress plugin
 * and community SDKs (docs/research/12-courier-apis.md §CarryBee). Headers Client-ID, Client-Secret,
 * Client-Context; envelope {error, message, data}. Verify against a real merchant account before launch.
 *
 * Credentials: client_id, client_secret, client_context. Account store_id = CarryBee store id.
 */
class CarryBeeGateway extends AbstractGateway
{
    public function code(): CourierCode
    {
        return CourierCode::CarryBee;
    }

    protected function api(CourierAccount $account): PendingRequest
    {
        $id = (string) $account->credential('client_id');
        $secret = (string) $account->credential('client_secret');
        if ($id === '' || $secret === '') {
            throw new CourierAuthException(__('couriers.errors.missing_credentials'));
        }
        $base = config('couriers.sandbox') ? config('couriers.carrybee.sandbox_url') : config('couriers.carrybee.base_url');

        return $this->client()->baseUrl(rtrim((string) $base, '/').'/api/v2')->withHeaders([
            'Client-ID' => $id,
            'Client-Secret' => $secret,
            'Client-Context' => (string) $account->credential('client_context', ''),
        ]);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    protected function call(CourierAccount $account, string $method, string $path, array $data = []): array
    {
        $json = $this->send($this->api($account), $method, $path, $data);
        if (($json['error'] ?? false) === true) {
            throw new CourierException((string) ($json['message'] ?? __('couriers.errors.unexpected')), 'COURIER_ERROR', 422);
        }

        return $json;
    }

    public function testConnection(CourierAccount $account): ConnectionResult
    {
        $json = $this->call($account, 'GET', '/stores');
        $stores = self::stores(self::rows($json['data']['stores'] ?? $json['data'] ?? []), ['id', 'store_id'], ['name', 'store_name'], 'address');
        $store = collect($stores)->firstWhere('id', (string) $account->store_id) ?? ($stores[0] ?? null);

        return new ConnectionResult(ok: true, latencyMs: $this->lastLatencyMs, storeId: $store['id'] ?? null, storeName: $store['name'] ?? null, stores: $stores);
    }

    public function createConsignment(CourierAccount $account, ParcelRequest $parcel): ConsignmentResult
    {
        if (! $account->store_id) {
            throw new CourierException(__('couriers.errors.store_required'), 'COURIER_VALIDATION', 422);
        }
        $location = [];
        if (empty($parcel->extra['carrybee_city_id'])) {
            try {
                $loc = $this->call($account, 'POST', '/address-details', ['query' => $parcel->recipientAddress]);
                $location = array_filter(['city_id' => $loc['data']['city_id'] ?? null, 'zone_id' => $loc['data']['zone_id'] ?? null]);
            } catch (CourierException) {
                $location = []; // CarryBee auto-detects from the address when ids are missing
            }
        } else {
            $location = array_filter(['city_id' => $parcel->extra['carrybee_city_id'], 'zone_id' => $parcel->extra['carrybee_zone_id'] ?? null, 'area_id' => $parcel->extra['carrybee_area_id'] ?? null]);
        }

        $json = $this->call($account, 'POST', '/orders', array_filter([
            'store_id' => (string) $account->store_id,
            'merchant_order_id' => $parcel->invoice,
            'delivery_type' => 1,
            'product_type' => 2,
            'recipient_phone' => $parcel->recipientPhone,
            'recipient_name' => $parcel->recipientName,
            'recipient_address' => $parcel->recipientAddress,
            'item_weight' => $parcel->weightGrams,
            'item_quantity' => $parcel->quantity,
            'collectable_amount' => $parcel->codTaka(),
            'special_instruction' => $parcel->note,
            'product_description' => $parcel->itemDescription,
        ] + $location, fn ($v) => $v !== null && $v !== ''));

        $o = $json['data']['order'] ?? null;
        if (! is_array($o) || empty($o['consignment_id'])) {
            throw new CourierException((string) ($json['message'] ?? __('couriers.errors.booking_failed', ['courier' => 'CarryBee'])), 'COURIER_VALIDATION', 422);
        }

        return new ConsignmentResult(
            consignmentId: (string) $o['consignment_id'],
            status: ConsignmentStatus::Booked,
            trackingCode: (string) $o['consignment_id'],
            rawStatus: 'order.created',
            deliveryChargeMinor: self::toMinor($o['delivery_fee'] ?? null),
            raw: array_intersect_key($o, array_flip(['consignment_id', 'merchant_order_id', 'collectable_amount', 'cod_fee', 'delivery_fee'])),
        );
    }

    public function track(CourierAccount $account, CourierConsignment $consignment): TrackResult
    {
        $json = $this->call($account, 'GET', '/orders/'.rawurlencode((string) $consignment->consignment_id).'/details');
        $d = $json['data'] ?? [];
        $raw = (string) ($d['transfer_status'] ?? $d['courier_status'] ?? $d['status'] ?? 'pending');

        return new TrackResult($this->mapStatus($raw), $raw, $d['reason'] ?? null, isset($d['updated_at']) ? Carbon::parse((string) $d['updated_at']) : null);
    }

    public function cancel(CourierAccount $account, CourierConsignment $consignment): void
    {
        $this->call($account, 'POST', '/orders/'.rawurlencode((string) $consignment->consignment_id).'/cancel', ['cancellation_reason' => 'Cancelled by merchant']);
    }

    /** HMAC check: X-BEE-Signature = "sha256=" + hex HMAC-SHA256(secret, X-BEE-Timestamp + "." + body). */
    public static function verifySignature(Request $request, string $secret): bool
    {
        $sig = (string) $request->header('X-BEE-Signature', '');
        if ($sig === '') {
            return false;
        }
        $ts = (string) $request->header('X-BEE-Timestamp', '');
        if ($ts !== '' && ctype_digit($ts) && abs(time() - (int) $ts) > 300) {
            return false;
        }
        if (! str_starts_with($sig, 'sha256=')) {
            return hash_equals($secret, $sig); // legacy plain-secret mode
        }
        $expected = 'sha256='.hash_hmac('sha256', $ts.'.'.$request->getContent(), $secret);

        return hash_equals($expected, $sig);
    }

    public function parseWebhook(Request $request): ?WebhookUpdate
    {
        $event = (string) $request->input('event', '');
        if ($event === '' || $event === 'webhook.integration') {
            return null;
        }

        return new WebhookUpdate(
            consignmentId: $request->input('consignment_id') !== null ? (string) $request->input('consignment_id') : null,
            invoice: $request->input('merchant_order_id') !== null ? (string) $request->input('merchant_order_id') : null,
            status: $this->mapStatus($event),
            rawStatus: $event,
            message: $request->input('reason'),
            occurredAt: $request->input('timestamp') ? Carbon::parse((string) $request->input('timestamp')) : null,
            deliveryChargeMinor: self::toMinor($request->input('delivery_fee')),
            eventId: $event.'@'.$request->input('timestamp'),
        );
    }

    public function mapStatus(string $raw): ConsignmentStatus
    {
        $s = Str::of($raw)->lower()->replace(['order.', '-', ' '], ['', '_', '_'])->toString();

        return match (true) {
            in_array($s, ['created', 'updated', 'pending', 'pickup_requested', 'assigned_for_pickup', 'pickup_failed'], true) => ConsignmentStatus::Booked,
            in_array($s, ['pickup_cancelled', 'cancelled'], true) => ConsignmentStatus::Cancelled,
            in_array($s, ['picked', 'picked_up'], true) => ConsignmentStatus::PickedUp,
            in_array($s, ['assigned_for_delivery', 'out_for_delivery'], true) => ConsignmentStatus::OutForDelivery,
            in_array($s, ['on_hold', 'delivery_failed', 'hold'], true) => ConsignmentStatus::Hold,
            str_starts_with($s, 'partial') => ConsignmentStatus::PartialDelivered,
            $s === 'delivered' => ConsignmentStatus::Delivered,
            str_starts_with($s, 'return') || $s === 'paid_return' => ConsignmentStatus::Returned,
            default => ConsignmentStatus::InTransit,
        };
    }
}
