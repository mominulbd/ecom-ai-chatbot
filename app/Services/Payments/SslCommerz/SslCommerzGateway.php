<?php

declare(strict_types=1);

namespace App\Services\Payments\SslCommerz;

use App\Services\Payments\GatewayException;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;

/**
 * SSLCommerz hosted checkout (v4): cards, bKash, Nagad, Rocket, net banking.
 *
 *   1. initSession()  → POST /gwprocess/v4/api.php        → GatewayPageURL (redirect the payer there)
 *   2. payer returns to success/fail/cancel URLs (POST), and SSLCommerz posts the IPN (server to server)
 *   3. validate(val_id) → GET /validator/api/validationserverAPI.php → status VALID | VALIDATED
 *
 * Credentials default to config('billing.gateways.sslcommerz') (sandbox "testbox"); pass others for a merchant.
 */
final class SslCommerzGateway
{
    /** @var array{store_id: string, store_password: string, sandbox: bool, sandbox_url: string, live_url: string} */
    private array $config;

    /**
     * @param  array<string, mixed>|null  $config
     */
    public function __construct(?array $config = null)
    {
        /** @var array{store_id: string, store_password: string, sandbox: bool, sandbox_url: string, live_url: string} $merged */
        $merged = array_merge((array) config('billing.gateways.sslcommerz'), $config ?? []);
        $this->config = $merged;
    }

    public function baseUrl(): string
    {
        return rtrim($this->config['sandbox'] ? $this->config['sandbox_url'] : $this->config['live_url'], '/');
    }

    /**
     * Start a hosted checkout session.
     *
     * @param  array{tran_id: string, amount_minor: int, success_url: string, fail_url: string, cancel_url: string, ipn_url: string, customer_name: string, customer_email: string, customer_phone: string, product_name: string, multi_card_name?: string|null, value_a?: string|null}  $p
     * @return array{redirect_url: string, session_key: string|null, raw: array<string, mixed>}
     */
    public function initSession(array $p): array
    {
        $payload = array_filter([
            'store_id' => $this->config['store_id'],
            'store_passwd' => $this->config['store_password'],
            'total_amount' => self::amount($p['amount_minor']),
            'currency' => 'BDT',
            'tran_id' => $p['tran_id'],
            'success_url' => $p['success_url'],
            'fail_url' => $p['fail_url'],
            'cancel_url' => $p['cancel_url'],
            'ipn_url' => $p['ipn_url'],
            'cus_name' => $p['customer_name'],
            'cus_email' => $p['customer_email'],
            'cus_phone' => $p['customer_phone'],
            'cus_add1' => 'Dhaka',
            'cus_city' => 'Dhaka',
            'cus_country' => 'Bangladesh',
            'shipping_method' => 'NO',
            'num_of_item' => 1,
            'product_name' => $p['product_name'],
            'product_category' => 'SaaS',
            'product_profile' => 'non-physical-goods',
            'multi_card_name' => $p['multi_card_name'] ?? null,
            'value_a' => $p['value_a'] ?? null,
        ], fn ($v) => $v !== null && $v !== '');

        try {
            $response = Http::asForm()->timeout(20)->post($this->baseUrl().'/gwprocess/v4/api.php', $payload);
        } catch (ConnectionException $e) {
            throw new GatewayException('SSLCommerz is unreachable.', previous: $e);
        }

        $data = (array) $response->json();

        if (! $response->successful() || strtoupper((string) ($data['status'] ?? '')) !== 'SUCCESS' || empty($data['GatewayPageURL'])) {
            throw new GatewayException('SSLCommerz session failed: '.($data['failedreason'] ?? $response->status()));
        }

        return [
            'redirect_url' => (string) $data['GatewayPageURL'],
            'session_key' => isset($data['sessionkey']) ? (string) $data['sessionkey'] : null,
            'raw' => array_intersect_key($data, array_flip(['status', 'sessionkey', 'GatewayPageURL', 'storeBanner', 'failedreason'])),
        ];
    }

    /**
     * Ask SSLCommerz whether a transaction is genuinely paid (the only trusted source; IPN bodies are not).
     *
     * @return array{valid: bool, status: string, tran_id: string|null, amount_minor: int|null, currency: string|null, bank_tran_id: string|null, card_type: string|null, card_no: string|null, raw: array<string, mixed>}
     */
    public function validate(string $valId): array
    {
        try {
            $response = Http::timeout(20)->get($this->baseUrl().'/validator/api/validationserverAPI.php', [
                'val_id' => $valId,
                'store_id' => $this->config['store_id'],
                'store_passwd' => $this->config['store_password'],
                'format' => 'json',
                'v' => 1,
            ]);
        } catch (ConnectionException $e) {
            throw new GatewayException('SSLCommerz validation is unreachable.', previous: $e);
        }

        $data = (array) $response->json();
        $status = strtoupper((string) ($data['status'] ?? 'INVALID'));

        return [
            'valid' => $response->successful() && in_array($status, ['VALID', 'VALIDATED'], true),
            'status' => $status,
            'tran_id' => isset($data['tran_id']) ? (string) $data['tran_id'] : null,
            'amount_minor' => isset($data['currency_amount']) || isset($data['amount'])
                ? (int) round(((float) ($data['currency_amount'] ?? $data['amount'])) * 100) : null,
            'currency' => isset($data['currency_type']) ? (string) $data['currency_type'] : (isset($data['currency']) ? (string) $data['currency'] : null),
            'bank_tran_id' => isset($data['bank_tran_id']) ? (string) $data['bank_tran_id'] : null,
            'card_type' => isset($data['card_type']) ? (string) $data['card_type'] : null,
            'card_no' => isset($data['card_no']) ? (string) $data['card_no'] : null,
            'raw' => array_diff_key($data, array_flip(['store_id', 'store_passwd'])),
        ];
    }

    /**
     * Verify the IPN/redirect `verify_sign` (md5 over the listed keys + md5(store password)), a cheap pre-check
     * before calling the validation API.
     *
     * @param  array<string, mixed>  $post
     */
    public function verifySignature(array $post): bool
    {
        if (empty($post['verify_sign']) || empty($post['verify_key'])) {
            return false;
        }

        $keys = explode(',', (string) $post['verify_key']);
        $data = [];
        foreach ($keys as $key) {
            $data[$key] = (string) ($post[$key] ?? '');
        }
        $data['store_passwd'] = md5($this->config['store_password']);
        ksort($data);

        $hash = md5(urldecode(http_build_query($data)));

        return hash_equals($hash, (string) $post['verify_sign']);
    }

    /** SSLCommerz `multi_card_name` preset for our checkout method keys. */
    public static function cardsFor(?string $method): ?string
    {
        return match ($method) {
            'bkash' => 'bkash',
            'nagad' => 'nagad',
            'rocket' => 'dbbl_mobilebank',
            'card' => 'visacard,mastercard,amexcard,othercards',
            default => null,
        };
    }

    public static function amount(int $minor): string
    {
        return number_format($minor / 100, 2, '.', '');
    }
}
