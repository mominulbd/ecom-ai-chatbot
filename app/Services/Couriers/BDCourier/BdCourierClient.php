<?php

declare(strict_types=1);

namespace App\Services\Couriers\BDCourier;

use App\Services\Couriers\Exceptions\CourierAuthException;
use App\Services\Couriers\Exceptions\CourierException;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Support\Facades\Http;

/**
 * BDCourier (api.bdcourier.com) courier-history lookup by phone, Bearer API key.
 *  - POST /courier-check {phone} → data.{pathao|steadfast|redx|paperfly|carrybee|parceldex|…}
 *    {name, logo, total_parcel, success_parcel, cancelled_parcel, success_ratio} + data.summary
 *  - GET /my-plan → usage (api_calls, call_limit, …), used as the connection test.
 * Response shapes come from copies of the login-gated docs (docs/research/12-courier-apis.md §BDCourier).
 */
class BdCourierClient
{
    public int $lastLatencyMs = 0;

    /** Courier keys we map onto our CourierCode values (others are kept under their own key). */
    public const array COURIER_KEYS = ['steadfast', 'pathao', 'redx', 'paperfly', 'carrybee', 'ecourier', 'parceldex', 'courierfast'];

    protected function client(string $apiKey): PendingRequest
    {
        if ($apiKey === '') {
            throw new CourierAuthException('BDCourier API key missing');
        }

        return Http::baseUrl(rtrim((string) config('couriers.bdcourier.base_url'), '/'))
            ->acceptJson()->asJson()->withToken($apiKey)
            ->timeout((int) config('couriers.http_timeout', 15))->connectTimeout(5);
    }

    /**
     * @return array{api_calls: int|null, call_limit: int|null, plan_name: string|null}
     */
    public function plan(string $apiKey): array
    {
        $json = $this->request($apiKey, 'GET', '/my-plan');
        $d = $json['data'] ?? [];

        return [
            'api_calls' => isset($d['api_calls']) ? (int) $d['api_calls'] : null,
            'call_limit' => isset($d['call_limit']) ? (int) $d['call_limit'] + (int) ($d['paid_limit'] ?? 0) : null,
            'plan_name' => $d['plan_name'] ?? null,
        ];
    }

    /**
     * @return array{summary: array{total: int, delivered: int, cancelled: int, rate: int|null}, couriers: list<array{courier: string, name: string, total: int, delivered: int, cancelled: int, rate: int|null}>, reports: int, raw: array<string, mixed>}
     */
    public function check(string $apiKey, string $localPhone): array
    {
        $json = $this->request($apiKey, 'POST', '/courier-check', ['phone' => $localPhone]);
        if (($json['status'] ?? 'success') !== 'success' && ! isset($json['data'])) {
            throw new CourierException((string) ($json['message'] ?? $json['error'] ?? 'BDCourier check failed'));
        }
        $data = (array) ($json['data'] ?? []);
        $couriers = [];
        foreach ($data as $key => $row) {
            if ($key === 'summary' || ! is_array($row) || ! isset($row['total_parcel'])) {
                continue;
            }
            $total = (int) $row['total_parcel'];
            $delivered = (int) ($row['success_parcel'] ?? 0);
            $couriers[] = [
                'courier' => (string) $key,
                'name' => (string) ($row['name'] ?? ucfirst((string) $key)),
                'total' => $total,
                'delivered' => $delivered,
                'cancelled' => (int) ($row['cancelled_parcel'] ?? max(0, $total - $delivered)),
                'rate' => $total > 0 ? (int) round($delivered * 100 / $total) : null,
            ];
        }
        $s = (array) ($data['summary'] ?? []);
        $total = (int) ($s['total_parcel'] ?? array_sum(array_column($couriers, 'total')));
        $delivered = (int) ($s['success_parcel'] ?? array_sum(array_column($couriers, 'delivered')));
        $cancelled = (int) ($s['cancelled_parcel'] ?? array_sum(array_column($couriers, 'cancelled')));
        $reports = $json['reports'] ?? $data['reports'] ?? [];

        return [
            'summary' => ['total' => $total, 'delivered' => $delivered, 'cancelled' => $cancelled, 'rate' => $total > 0 ? (int) round($delivered * 100 / $total) : null],
            'couriers' => $couriers,
            'reports' => is_array($reports) ? count($reports) : 0,
            'raw' => ['summary' => $s, 'reports' => is_array($reports) ? count($reports) : 0],
        ];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    protected function request(string $apiKey, string $method, string $path, array $data = []): array
    {
        $start = hrtime(true);
        try {
            $r = $method === 'GET' ? $this->client($apiKey)->get($path, $data) : $this->client($apiKey)->post($path, $data);
        } catch (ConnectionException) {
            throw new CourierException(__('couriers.errors.unreachable', ['courier' => 'BDCourier']), 'COURIER_UNREACHABLE', 503);
        } finally {
            $this->lastLatencyMs = (int) round((hrtime(true) - $start) / 1_000_000);
        }
        if (in_array($r->status(), [401, 403], true)) {
            throw new CourierAuthException((string) ($r->json('message') ?? 'Unauthorized'), $r->status());
        }
        if ($r->status() === 429) {
            throw new CourierException(__('couriers.errors.quota'), 'RISK_QUOTA_EXCEEDED', 429);
        }
        if ($r->failed()) {
            throw new CourierException((string) ($r->json('message') ?? 'BDCourier error '.$r->status()), 'COURIER_ERROR', $r->status());
        }

        return (array) ($r->json() ?? []);
    }
}
