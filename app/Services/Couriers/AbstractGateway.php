<?php

declare(strict_types=1);

namespace App\Services\Couriers;

use App\Enums\Couriers\CourierCode;
use App\Models\CourierAccount;
use App\Models\CourierConsignment;
use App\Services\Couriers\Contracts\CourierGateway;
use App\Services\Couriers\Data\ParcelRequest;
use App\Services\Couriers\Data\Quote;
use App\Services\Couriers\Exceptions\CourierAuthException;
use App\Services\Couriers\Exceptions\CourierException;
use App\Services\Couriers\Exceptions\CourierNotSupported;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use InvalidArgumentException;

/**
 * Shared HTTP plumbing: timeouts, latency measurement and uniform error mapping.
 */
abstract class AbstractGateway implements CourierGateway
{
    /** Latency of the last request in ms. */
    protected int $lastLatencyMs = 0;

    abstract public function code(): CourierCode;

    /**
     * The object rows of a JSON list from a courier API; anything that is not an object is dropped.
     *
     * @return list<array<mixed>>
     */
    protected static function rows(mixed $list): array
    {
        return is_array($list) ? array_values(array_filter($list, 'is_array')) : [];
    }

    /**
     * Normalise a courier's pickup-store rows; rows without an id are dropped.
     *
     * @param  list<array<mixed>>  $rows
     * @param  list<string>  $idKeys  the first key present wins (APIs differ between versions)
     * @param  list<string>  $nameKeys
     * @return list<array{id: string, name: string, address: string|null}>
     */
    protected static function stores(array $rows, array $idKeys, array $nameKeys, string $addressKey): array
    {
        $pick = static function (array $row, array $keys): string {
            foreach ($keys as $key) {
                if (isset($row[$key]) && is_scalar($row[$key])) {
                    return (string) $row[$key];
                }
            }

            return '';
        };

        $stores = [];
        foreach ($rows as $row) {
            $id = $pick($row, $idKeys);
            if ($id === '') {
                continue;
            }
            $stores[] = ['id' => $id, 'name' => $pick($row, $nameKeys), 'address' => is_string($row[$addressKey] ?? null) ? $row[$addressKey] : null];
        }

        return $stores;
    }

    protected function client(): PendingRequest
    {
        return Http::acceptJson()->asJson()->timeout(config('couriers.http_timeout', 15))->connectTimeout(5);
    }

    /**
     * Send a request and map failures. 401/403 → CourierAuthException, other 4xx/5xx → CourierException.
     *
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    protected function send(PendingRequest $client, string $method, string $url, array $data = []): array
    {
        $start = hrtime(true);
        try {
            /** @var Response $response */
            $response = match (strtoupper($method)) {
                'GET' => $client->get($url, $data),
                'POST' => $client->post($url, $data),
                'PATCH' => $client->patch($url, $data),
                'PUT' => $client->put($url, $data),
                'DELETE' => $client->delete($url, $data),
                default => throw new InvalidArgumentException("Unsupported HTTP method [{$method}]."),
            };
        } catch (ConnectionException) {
            throw new CourierException(__('couriers.errors.unreachable', ['courier' => $this->code()->label()]), 'COURIER_UNREACHABLE', 503);
        } finally {
            $this->lastLatencyMs = (int) round((hrtime(true) - $start) / 1_000_000);
        }

        if (in_array($response->status(), [401, 403], true)) {
            throw new CourierAuthException($this->errorMessage($response) ?? __('couriers.errors.unauthorized'), $response->status());
        }
        if ($response->failed()) {
            throw new CourierException(
                $this->errorMessage($response) ?? __('couriers.errors.failed', ['courier' => $this->code()->label(), 'status' => $response->status()]),
                $response->status() === 422 ? 'COURIER_VALIDATION' : 'COURIER_ERROR',
                $response->status(),
            );
        }

        return (array) ($response->json() ?? []);
    }

    /** Best-effort error text from a courier response (couriers use message / errors / error). */
    protected function errorMessage(Response $response): ?string
    {
        $json = $response->json();
        if (! is_array($json)) {
            return null;
        }
        if (isset($json['errors']) && is_array($json['errors'])) {
            $first = collect($json['errors'])->flatten()->first();
            if (is_string($first)) {
                return mb_substr($first, 0, 200);
            }
        }
        foreach (['message', 'error', 'msg'] as $k) {
            if (isset($json[$k]) && is_string($json[$k])) {
                return mb_substr($json[$k], 0, 200);
            }
        }

        return null;
    }

    public function quote(CourierAccount $account, ParcelRequest $parcel): ?Quote
    {
        return null;
    }

    public function cancel(CourierAccount $account, CourierConsignment $consignment): void
    {
        throw new CourierNotSupported($this->code()->label(), 'cancel');
    }

    protected static function toMinor(mixed $taka): ?int
    {
        return is_numeric($taka) ? (int) round(((float) $taka) * 100) : null;
    }
}
