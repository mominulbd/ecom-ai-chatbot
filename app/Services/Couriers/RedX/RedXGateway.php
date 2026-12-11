<?php

declare(strict_types=1);

namespace App\Services\Couriers\RedX;

use App\Enums\Couriers\ConsignmentStatus;
use App\Enums\Couriers\CourierCode;
use App\Models\CourierAccount;
use App\Models\CourierConsignment;
use App\Services\Couriers\AbstractGateway;
use App\Services\Couriers\Data\ConnectionResult;
use App\Services\Couriers\Data\ConsignmentResult;
use App\Services\Couriers\Data\ParcelRequest;
use App\Services\Couriers\Data\Quote;
use App\Services\Couriers\Data\TrackResult;
use App\Services\Couriers\Data\WebhookUpdate;
use App\Services\Couriers\Exceptions\CourierAuthException;
use App\Services\Couriers\Exceptions\CourierException;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

/**
 * RedX (ShopUp) OpenAPI — `API-ACCESS-TOKEN: Bearer <jwt>`. The JWT is issued in the RedX merchant
 * panel and expires; on 401 the account is marked needs_reauth (there is no refresh flow).
 * Status values in parcel info are partly unverified (docs/research/12-courier-apis.md §RedX).
 *
 * Credentials: access_token. Settings: pickup_store_id, pickup_area_id, area_map (district → area id).
 */
class RedXGateway extends AbstractGateway
{
    public function code(): CourierCode
    {
        return CourierCode::RedX;
    }

    protected function api(CourierAccount $account): PendingRequest
    {
        $token = (string) $account->credential('access_token');
        if ($token === '') {
            throw new CourierAuthException(__('couriers.errors.missing_credentials'));
        }
        $base = config('couriers.sandbox') ? config('couriers.redx.sandbox_url') : config('couriers.redx.base_url');

        return $this->client()->baseUrl(rtrim((string) $base, '/'))
            ->withHeaders(['API-ACCESS-TOKEN' => 'Bearer '.preg_replace('/^Bearer\s+/i', '', $token)]);
    }

    public function testConnection(CourierAccount $account): ConnectionResult
    {
        $json = $this->send($this->api($account), 'GET', '/pickup/stores');
        $stores = self::stores(self::rows($json['pickup_stores'] ?? []), ['id'], ['name'], 'address');
        $store = collect($stores)->firstWhere('id', (string) $account->store_id) ?? ($stores[0] ?? null);

        return new ConnectionResult(ok: true, latencyMs: $this->lastLatencyMs, storeId: $store['id'] ?? null, storeName: $store['name'] ?? null, stores: $stores);
    }

    /**
     * @return array{id: int, name: string}
     */
    public function resolveArea(CourierAccount $account, ParcelRequest $parcel): array
    {
        if (! empty($parcel->extra['redx_area_id'])) {
            return ['id' => (int) $parcel->extra['redx_area_id'], 'name' => (string) ($parcel->extra['redx_area_name'] ?? $parcel->area ?? $parcel->district)];
        }
        $json = $this->send($this->api($account), 'GET', '/areas', array_filter(['district_name' => $parcel->district]));
        $areas = collect(self::rows($json['areas'] ?? []));
        $wanted = Str::lower((string) ($parcel->area ?? ''));
        $match = ($wanted !== '' ? $areas->first(fn ($a) => str_contains(Str::lower((string) $a['name']), $wanted)) : null) ?? $areas->first();
        if (! $match) {
            throw new CourierException(__('couriers.errors.location_unmapped', ['courier' => 'RedX']), 'COURIER_VALIDATION', 422);
        }

        return ['id' => (int) $match['id'], 'name' => (string) $match['name']];
    }

    public function quote(CourierAccount $account, ParcelRequest $parcel): ?Quote
    {
        $area = $this->resolveArea($account, $parcel);
        $json = $this->send($this->api($account), 'GET', '/charge/charge_calculator', [
            'delivery_area_id' => $area['id'],
            'pickup_area_id' => (int) $account->setting('pickup_area_id', 0),
            'cash_collection_amount' => $parcel->codTaka(),
            'weight' => $parcel->weightGrams,
        ]);

        return isset($json['deliveryCharge']) ? new Quote((int) self::toMinor($json['deliveryCharge']), self::toMinor($json['codCharge'] ?? null)) : null;
    }

    public function createConsignment(CourierAccount $account, ParcelRequest $parcel): ConsignmentResult
    {
        $area = $this->resolveArea($account, $parcel);
        $json = $this->send($this->api($account), 'POST', '/parcel', array_filter([
            'customer_name' => $parcel->recipientName,
            'customer_phone' => $parcel->recipientPhone,
            'delivery_area' => $area['name'],
            'delivery_area_id' => $area['id'],
            'customer_address' => $parcel->recipientAddress,
            'merchant_invoice_id' => $parcel->invoice,
            'cash_collection_amount' => (string) $parcel->codTaka(),
            'parcel_weight' => $parcel->weightGrams,
            'instruction' => $parcel->note,
            'value' => (int) round($parcel->valueMinor / 100),
            'pickup_store_id' => $account->store_id ? (int) $account->store_id : null,
            'parcel_details_json' => $parcel->itemDescription ? [['name' => $parcel->itemDescription, 'category' => 'general', 'value' => (int) round($parcel->valueMinor / 100)]] : null,
        ], fn ($v) => $v !== null && $v !== ''));

        if (empty($json['tracking_id'])) {
            throw new CourierException($json['message'] ?? __('couriers.errors.booking_failed', ['courier' => 'RedX']), 'COURIER_VALIDATION', 422);
        }

        return new ConsignmentResult(
            consignmentId: (string) $json['tracking_id'],
            status: ConsignmentStatus::Booked,
            trackingCode: (string) $json['tracking_id'],
            rawStatus: 'pickup-pending',
            raw: ['tracking_id' => (string) $json['tracking_id']],
        );
    }

    public function track(CourierAccount $account, CourierConsignment $consignment): TrackResult
    {
        $json = $this->send($this->api($account), 'GET', '/parcel/info/'.rawurlencode((string) $consignment->consignment_id));
        $raw = (string) ($json['parcel']['status'] ?? 'pickup-pending');

        return new TrackResult($this->mapStatus($raw), $raw);
    }

    public function cancel(CourierAccount $account, CourierConsignment $consignment): void
    {
        $json = $this->send($this->api($account), 'PATCH', '/parcels', [
            'entity_type' => 'parcel-tracking-id',
            'entity_id' => (string) $consignment->consignment_id,
            'update_details' => ['property_name' => 'status', 'new_value' => 'cancelled', 'reason' => 'Cancelled by merchant'],
        ]);
        if (array_key_exists('success', $json) && ! $json['success']) {
            throw new CourierException($json['message'] ?? __('couriers.errors.cancel_failed'), 'COURIER_ERROR', 422);
        }
    }

    public function parseWebhook(Request $request): ?WebhookUpdate
    {
        $raw = (string) $request->input('status', '');
        $id = $request->input('tracking_number');
        if ($raw === '' || $id === null) {
            return null;
        }

        return new WebhookUpdate(
            consignmentId: (string) $id,
            invoice: $request->input('invoice_number') !== null ? (string) $request->input('invoice_number') : null,
            status: $this->mapStatus($raw),
            rawStatus: $raw,
            message: $request->input('message_bn') ?? $request->input('message_en'),
            occurredAt: $request->input('timestamp') ? Carbon::parse((string) $request->input('timestamp')) : null,
        );
    }

    /**
     * Webhook statuses: ready-for-delivery, delivery-in-progress, delivered, agent-hold, agent-returning,
     * returned, agent-area-change. Parcel info adds pickup-pending / cancelled (unverified).
     */
    public function mapStatus(string $raw): ConsignmentStatus
    {
        $s = Str::of($raw)->lower()->replace(['_', ' '], '-')->toString();

        return match ($s) {
            'pickup-pending', 'pending', 'created' => ConsignmentStatus::Booked,
            'picked-up', 'pickup-done' => ConsignmentStatus::PickedUp,
            'ready-for-delivery', 'agent-area-change', 'in-transit' => ConsignmentStatus::InTransit,
            'delivery-in-progress' => ConsignmentStatus::OutForDelivery,
            'agent-hold', 'hold' => ConsignmentStatus::Hold,
            'delivered' => ConsignmentStatus::Delivered,
            'partial-delivered', 'partial-delivery' => ConsignmentStatus::PartialDelivered,
            'agent-returning', 'returned' => ConsignmentStatus::Returned,
            'cancelled', 'canceled' => ConsignmentStatus::Cancelled,
            default => ConsignmentStatus::InTransit,
        };
    }
}
