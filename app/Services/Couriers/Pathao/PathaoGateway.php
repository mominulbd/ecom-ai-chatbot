<?php

declare(strict_types=1);

namespace App\Services\Couriers\Pathao;

use App\Enums\Couriers\ConsignmentStatus;
use App\Enums\Couriers\CourierCode;
use App\Enums\Couriers\CourierZone;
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
 * Pathao Courier merchant ("Aladdin") API. OAuth password grant → access token (+ refresh token),
 * stores, city/zone/area lookup, price plan, order create / info. See docs/research/12-courier-apis.md.
 *
 * Credentials: client_id, client_secret, username, password. Settings: store_id (account column),
 * city_map/zone_map caches. Tokens are stored encrypted on the account and refreshed when expiring.
 */
class PathaoGateway extends AbstractGateway
{
    private const string API = '/aladdin/api/v1';

    public function code(): CourierCode
    {
        return CourierCode::Pathao;
    }

    protected function baseUrl(): string
    {
        return rtrim((string) (config('couriers.sandbox') ? config('couriers.pathao.sandbox_url') : config('couriers.pathao.base_url')), '/');
    }

    /** Issue (or refresh) the OAuth token and persist it on the account. */
    public function issueToken(CourierAccount $account, bool $forceNew = false): string
    {
        if (! $forceNew && $account->access_token && $account->token_expires_at?->isAfter(now()->addMinutes(5))) {
            return (string) $account->access_token;
        }

        $base = [
            'client_id' => (string) $account->credential('client_id'),
            'client_secret' => (string) $account->credential('client_secret'),
        ];
        if ($base['client_id'] === '' || $base['client_secret'] === '') {
            throw new CourierAuthException(__('couriers.errors.missing_credentials'));
        }

        $json = null;
        if (! $forceNew && $account->refresh_token) {
            try {
                $json = $this->send($this->client()->baseUrl($this->baseUrl()), 'POST', self::API.'/issue-token', $base + [
                    'grant_type' => 'refresh_token',
                    'refresh_token' => (string) $account->refresh_token,
                ]);
            } catch (CourierException) {
                $json = null; // fall back to the password grant
            }
        }
        $json ??= $this->send($this->client()->baseUrl($this->baseUrl()), 'POST', self::API.'/issue-token', $base + [
            'grant_type' => 'password',
            'username' => (string) $account->credential('username'),
            'password' => (string) $account->credential('password'),
        ]);

        $token = $json['access_token'] ?? null;
        if (! is_string($token) || $token === '') {
            throw new CourierAuthException($json['message'] ?? __('couriers.errors.unauthorized'));
        }

        $account->forceFill([
            'access_token' => $token,
            'refresh_token' => $json['refresh_token'] ?? $account->refresh_token,
            'token_expires_at' => now()->addSeconds((int) ($json['expires_in'] ?? 432000)),
        ])->save();

        return $token;
    }

    protected function api(CourierAccount $account): PendingRequest
    {
        return $this->client()->baseUrl($this->baseUrl())->withToken($this->issueToken($account));
    }

    /**
     * Run a call; on 401 refresh the token once and retry.
     *
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    protected function call(CourierAccount $account, string $method, string $path, array $data = []): array
    {
        try {
            return $this->send($this->api($account), $method, self::API.$path, $data);
        } catch (CourierAuthException) {
            $this->issueToken($account, forceNew: true);

            return $this->send($this->api($account), $method, self::API.$path, $data);
        }
    }

    public function testConnection(CourierAccount $account): ConnectionResult
    {
        $this->issueToken($account, forceNew: true);
        $json = $this->call($account, 'GET', '/stores');
        $stores = self::stores(self::rows($json['data']['data'] ?? []), ['store_id'], ['store_name'], 'store_address');

        $store = collect($stores)->firstWhere('id', (string) $account->store_id) ?? ($stores[0] ?? null);

        return new ConnectionResult(
            ok: true,
            latencyMs: $this->lastLatencyMs,
            storeId: $store['id'] ?? null,
            storeName: $store['name'] ?? null,
            stores: $stores,
        );
    }

    /**
     * @return list<array{id: int, name: string}>
     */
    public function cities(CourierAccount $account): array
    {
        $json = $this->call($account, 'GET', '/city-list');

        return array_map(fn (array $c) => ['id' => (int) $c['city_id'], 'name' => (string) $c['city_name']], self::rows($json['data']['data'] ?? []));
    }

    /**
     * @return list<array{id: int, name: string}>
     */
    public function zones(CourierAccount $account, int $cityId): array
    {
        $json = $this->call($account, 'GET', "/cities/{$cityId}/zone-list");

        return array_map(fn (array $z) => ['id' => (int) $z['zone_id'], 'name' => (string) $z['zone_name']], self::rows($json['data']['data'] ?? []));
    }

    /**
     * @return list<array{id: int, name: string}>
     */
    public function areas(CourierAccount $account, int $zoneId): array
    {
        $json = $this->call($account, 'GET', "/zones/{$zoneId}/area-list");

        return array_map(fn (array $a) => ['id' => (int) $a['area_id'], 'name' => (string) $a['area_name']], self::rows($json['data']['data'] ?? []));
    }

    /**
     * Resolve Pathao city / zone ids from the parcel (explicit ids in `extra` win, else name match).
     *
     * @return array{city: int, zone: int, area: int|null}
     */
    public function resolveLocation(CourierAccount $account, ParcelRequest $parcel): array
    {
        $city = $parcel->extra['pathao_city_id'] ?? null;
        $zone = $parcel->extra['pathao_zone_id'] ?? null;
        $area = $parcel->extra['pathao_area_id'] ?? null;

        if (! $city) {
            $wanted = self::norm($parcel->district ?: 'Dhaka');
            $match = collect($this->cities($account))->first(fn ($c) => self::norm($c['name']) === $wanted)
                ?? collect($this->cities($account))->first(fn ($c) => str_contains(self::norm($c['name']), $wanted) || str_contains($wanted, self::norm($c['name'])));
            $city = $match['id'] ?? null;
        }
        if ($city && ! $zone) {
            $zones = $this->zones($account, (int) $city);
            $wanted = self::norm((string) ($parcel->area ?: ''));
            $match = $wanted !== '' ? collect($zones)->first(fn ($z) => str_contains(self::norm($z['name']), $wanted) || str_contains($wanted, self::norm($z['name']))) : null;
            $zone = ($match ?? $zones[0] ?? [])['id'] ?? null;
        }
        if (! $city || ! $zone) {
            throw new CourierException(__('couriers.errors.location_unmapped', ['courier' => 'Pathao']), 'COURIER_VALIDATION', 422);
        }

        return ['city' => (int) $city, 'zone' => (int) $zone, 'area' => $area ? (int) $area : null];
    }

    public function quote(CourierAccount $account, ParcelRequest $parcel): ?Quote
    {
        $loc = $this->resolveLocation($account, $parcel);
        $json = $this->call($account, 'POST', '/merchant/price-plan', [
            'store_id' => (int) $account->store_id,
            'item_type' => 2,
            'delivery_type' => $parcel->deliveryType === 'express' ? 12 : 48,
            'item_weight' => max(0.5, $parcel->weightKg()),
            'recipient_city' => $loc['city'],
            'recipient_zone' => $loc['zone'],
        ]);
        $d = $json['data'] ?? [];
        $price = $d['final_price'] ?? $d['price'] ?? null;

        return is_numeric($price) ? new Quote(
            chargeMinor: (int) self::toMinor($price),
            codFeeMinor: isset($d['cod_percentage']) ? (int) round($parcel->codMinor * (float) $d['cod_percentage']) : null,
        ) : null;
    }

    public function createConsignment(CourierAccount $account, ParcelRequest $parcel): ConsignmentResult
    {
        if (! $account->store_id) {
            throw new CourierException(__('couriers.errors.store_required'), 'COURIER_VALIDATION', 422);
        }
        $loc = $this->resolveLocation($account, $parcel);

        $json = $this->call($account, 'POST', '/orders', array_filter([
            'store_id' => (int) $account->store_id,
            'merchant_order_id' => $parcel->invoice,
            'recipient_name' => mb_substr($parcel->recipientName, 0, 100),
            'recipient_phone' => $parcel->recipientPhone,
            'recipient_address' => mb_substr($parcel->recipientAddress, 0, 220),
            'recipient_city' => $loc['city'],
            'recipient_zone' => $loc['zone'],
            'recipient_area' => $loc['area'],
            'delivery_type' => $parcel->deliveryType === 'express' ? 12 : 48,
            'item_type' => 2,
            'special_instruction' => $parcel->note,
            'item_quantity' => $parcel->quantity,
            'item_weight' => max(0.5, $parcel->weightKg()),
            'amount_to_collect' => $parcel->codTaka(),
            'item_description' => $parcel->itemDescription,
        ], fn ($v) => $v !== null && $v !== '') + ['amount_to_collect' => $parcel->codTaka()]);

        $d = $json['data'] ?? null;
        if (! is_array($d) || empty($d['consignment_id'])) {
            throw new CourierException($json['message'] ?? __('couriers.errors.booking_failed', ['courier' => 'Pathao']), 'COURIER_VALIDATION', 422);
        }
        $raw = (string) ($d['order_status'] ?? 'Pending');

        return new ConsignmentResult(
            consignmentId: (string) $d['consignment_id'],
            status: ConsignmentStatus::Booked,
            trackingCode: (string) $d['consignment_id'],
            rawStatus: $raw,
            deliveryChargeMinor: self::toMinor($d['delivery_fee'] ?? null),
            raw: array_intersect_key($d, array_flip(['consignment_id', 'merchant_order_id', 'order_status', 'delivery_fee'])),
        );
    }

    public function track(CourierAccount $account, CourierConsignment $consignment): TrackResult
    {
        $json = $this->call($account, 'GET', '/orders/'.rawurlencode((string) $consignment->consignment_id).'/info');
        $d = $json['data'] ?? [];
        $raw = (string) ($d['order_status_slug'] ?? $d['order_status'] ?? 'Pending');

        return new TrackResult(
            $this->mapStatus($raw),
            $raw,
            occurredAt: isset($d['updated_at']) ? Carbon::parse((string) $d['updated_at']) : null,
        );
    }

    public function parseWebhook(Request $request): ?WebhookUpdate
    {
        $event = (string) $request->input('event', '');
        if ($event === '' || $event === 'webhook_integration') {
            return null;
        }
        $cid = $request->input('consignment_id');

        return new WebhookUpdate(
            consignmentId: $cid !== null ? (string) $cid : null,
            invoice: $request->input('merchant_order_id') !== null ? (string) $request->input('merchant_order_id') : null,
            status: $this->mapStatus($event),
            rawStatus: $event,
            message: $request->input('reason'),
            occurredAt: $request->input('updated_at') ? Carbon::parse((string) $request->input('updated_at')) : null,
            deliveryChargeMinor: self::toMinor($request->input('delivery_fee')),
            eventId: $request->input('timestamp') ? $event.'@'.$request->input('timestamp') : null,
        );
    }

    /**
     * Pathao order statuses (Pending, Pickup_Requested, Assigned_for_Pickup, Picked, Pickup_Failed,
     * Pickup_Cancelled, At_the_Sorting_HUB, In_Transit, Received_at_Last_Mile_HUB, Assigned_for_Delivery,
     * Delivered, Partial_Delivery, Return, Delivery_Failed, On_Hold, Paid_Return, Exchange) and webhook
     * events ("order.delivered", "order.pickup-cancelled", …).
     */
    public function mapStatus(string $raw): ConsignmentStatus
    {
        $s = Str::of($raw)->lower()->replace(['order.', '-', ' '], ['', '_', '_'])->toString();

        return match (true) {
            in_array($s, ['pending', 'created', 'updated', 'pickup_requested', 'assigned_for_pickup', 'pickup_failed'], true) => ConsignmentStatus::Booked,
            in_array($s, ['pickup_cancelled', 'pickup_cancel', 'cancelled'], true) => ConsignmentStatus::Cancelled,
            in_array($s, ['picked', 'picked_up'], true) => ConsignmentStatus::PickedUp,
            in_array($s, ['assigned_for_delivery', 'out_for_delivery'], true) => ConsignmentStatus::OutForDelivery,
            in_array($s, ['on_hold', 'hold', 'delivery_failed'], true) => ConsignmentStatus::Hold,
            str_starts_with($s, 'partial') => ConsignmentStatus::PartialDelivered,
            $s === 'delivered' => ConsignmentStatus::Delivered,
            in_array($s, ['return', 'returned', 'paid_return', 'returned_to_merchant'], true) => ConsignmentStatus::Returned,
            default => ConsignmentStatus::InTransit,
        };
    }

    /** Pathao zones whose names mean "sub-area" for our rate card. */
    public static function zoneFor(string $cityName): CourierZone
    {
        return CourierZone::forAddress($cityName);
    }

    private static function norm(string $s): string
    {
        return Str::of($s)->lower()->replaceMatches('/[^a-z0-9\x{0980}-\x{09FF}]+/u', '')->toString();
    }
}
