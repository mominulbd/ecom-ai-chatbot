<?php

declare(strict_types=1);

namespace App\Services\Payments\Bkash;

use App\Services\Payments\GatewayException;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;

/**
 * bKash Tokenized Checkout (v1.2.0-beta), one-time payments (mode 0011):
 *
 *   grantToken() → POST /tokenized/checkout/token/grant (cached ~55 min)
 *   create()     → POST /tokenized/checkout/create   → paymentID + bkashURL (redirect the payer there)
 *   bKash redirects to callbackURL?paymentID=…&status=success|failure|cancel
 *   execute()    → POST /tokenized/checkout/execute  → transactionStatus Completed + trxID
 *   query()      → POST /tokenized/checkout/payment/status (recovery when execute timed out)
 */
final class BkashGateway
{
    /** @var array{app_key: string, app_secret: string, username: string, password: string, sandbox: bool, sandbox_url: string, live_url: string} */
    private array $config;

    /**
     * @param  array<string, mixed>|null  $config
     */
    public function __construct(?array $config = null)
    {
        /** @var array{app_key: string, app_secret: string, username: string, password: string, sandbox: bool, sandbox_url: string, live_url: string} $merged */
        $merged = array_merge((array) config('billing.gateways.bkash'), $config ?? []);
        $this->config = $merged;
    }

    public function baseUrl(): string
    {
        return rtrim($this->config['sandbox'] ? $this->config['sandbox_url'] : $this->config['live_url'], '/');
    }

    public function grantToken(): string
    {
        $cacheKey = 'bkash:token:'.md5($this->baseUrl().$this->config['app_key'].$this->config['username']);

        /** @var string */
        return Cache::remember($cacheKey, now()->addMinutes(55), function (): string {
            $response = $this->send(fn () => Http::withHeaders([
                'username' => $this->config['username'],
                'password' => $this->config['password'],
            ])->acceptJson()->timeout(20)->post($this->baseUrl().'/tokenized/checkout/token/grant', [
                'app_key' => $this->config['app_key'],
                'app_secret' => $this->config['app_secret'],
            ]));

            $token = $response['id_token'] ?? null;
            if (! is_string($token) || $token === '') {
                throw new GatewayException('bKash token grant failed: '.($response['statusMessage'] ?? $response['msg'] ?? 'no token'));
            }

            return $token;
        });
    }

    /**
     * @return array{payment_id: string, redirect_url: string, raw: array<string, mixed>}
     */
    public function create(int $amountMinor, string $invoiceNumber, string $callbackUrl, string $payerReference = '01'): array
    {
        $data = $this->call('/tokenized/checkout/create', [
            'mode' => '0011',
            'payerReference' => $payerReference,
            'callbackURL' => $callbackUrl,
            'amount' => number_format($amountMinor / 100, 2, '.', ''),
            'currency' => 'BDT',
            'intent' => 'sale',
            'merchantInvoiceNumber' => $invoiceNumber,
        ]);

        if (($data['statusCode'] ?? null) !== '0000' || empty($data['paymentID']) || empty($data['bkashURL'])) {
            throw new GatewayException('bKash create failed: '.($data['statusMessage'] ?? 'unknown'));
        }

        return ['payment_id' => (string) $data['paymentID'], 'redirect_url' => (string) $data['bkashURL'], 'raw' => $data];
    }

    /**
     * @return array{completed: bool, trx_id: string|null, amount_minor: int|null, payer: string|null, status_code: string|null, message: string|null, raw: array<string, mixed>}
     */
    public function execute(string $paymentId): array
    {
        return $this->result($this->call('/tokenized/checkout/execute', ['paymentID' => $paymentId]));
    }

    /**
     * @return array{completed: bool, trx_id: string|null, amount_minor: int|null, payer: string|null, status_code: string|null, message: string|null, raw: array<string, mixed>}
     */
    public function query(string $paymentId): array
    {
        return $this->result($this->call('/tokenized/checkout/payment/status', ['paymentID' => $paymentId]));
    }

    /**
     * @param  array<string, mixed>  $body
     * @return array<string, mixed>
     */
    private function call(string $path, array $body): array
    {
        $token = $this->grantToken();

        return $this->send(fn () => Http::withHeaders([
            'Authorization' => $token,
            'X-APP-Key' => $this->config['app_key'],
        ])->acceptJson()->timeout(30)->post($this->baseUrl().$path, $body));
    }

    /**
     * @param  callable(): Response  $request
     * @return array<string, mixed>
     */
    private function send(callable $request): array
    {
        try {
            $response = $request();
        } catch (ConnectionException $e) {
            throw new GatewayException('bKash is unreachable.', previous: $e);
        }

        if ($response->serverError()) {
            throw new GatewayException('bKash returned HTTP '.$response->status());
        }

        return (array) $response->json();
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{completed: bool, trx_id: string|null, amount_minor: int|null, payer: string|null, status_code: string|null, message: string|null, raw: array<string, mixed>}
     */
    private function result(array $data): array
    {
        return [
            'completed' => ($data['transactionStatus'] ?? null) === 'Completed',
            'trx_id' => isset($data['trxID']) ? (string) $data['trxID'] : null,
            'amount_minor' => isset($data['amount']) ? (int) round(((float) $data['amount']) * 100) : null,
            'payer' => isset($data['customerMsisdn']) ? (string) $data['customerMsisdn'] : (isset($data['payerAccount']) ? (string) $data['payerAccount'] : null),
            'status_code' => isset($data['statusCode']) ? (string) $data['statusCode'] : null,
            'message' => isset($data['statusMessage']) ? (string) $data['statusMessage'] : null,
            'raw' => $data,
        ];
    }

    /** "01711-***789" style mask for receipts. */
    public static function maskMsisdn(?string $msisdn): ?string
    {
        if ($msisdn === null || strlen($msisdn) < 8) {
            return $msisdn;
        }

        $digits = preg_replace('/\D/', '', $msisdn) ?? '';
        $digits = str_starts_with($digits, '880') ? '0'.substr($digits, 3) : $digits;

        return substr($digits, 0, 5).'-***'.substr($digits, -3);
    }
}
