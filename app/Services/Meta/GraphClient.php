<?php

declare(strict_types=1);

namespace App\Services\Meta;

use App\Services\Meta\Exceptions\MetaApiException;
use App\Services\Meta\Exceptions\MetaErrorKind;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Sleep;

/**
 * Typed HTTP client for the Meta Graph API (graph.facebook.com), the Instagram API with Instagram Login
 * (graph.instagram.com) and the WhatsApp Cloud API (graph.facebook.com). Port of legacy packages/channels/src/graph.ts.
 *
 * - Adds `appsecret_proof` to graph.facebook.com calls made with a user/page/system-user token.
 * - Maps every failure to MetaApiException (ChannelNeedsReauth / MetaRateLimited subclasses).
 * - Idempotent GETs are retried with backoff on rate limits and transient errors; sends are never retried here
 *   (the outbound job decides, because a send may have been applied).
 * - Never logs or throws tokens.
 */
class GraphClient
{
    public const array HOSTS = [
        'facebook' => 'https://graph.facebook.com',
        'instagram' => 'https://graph.instagram.com',
    ];

    /** Retries for idempotent GETs on transient / throttled errors. */
    public int $getRetries = 2;

    public function version(): string
    {
        return (string) config('services.meta.graph_version', 'v23.0');
    }

    public function appId(): string
    {
        return (string) config('services.meta.app_id');
    }

    public function appSecret(): string
    {
        return (string) config('services.meta.app_secret');
    }

    public function instagramAppId(): string
    {
        return (string) config('services.meta.instagram_app_id');
    }

    public function instagramAppSecret(): string
    {
        return (string) config('services.meta.instagram_app_secret');
    }

    /** App access token ("app_id|app_secret") for debug_token and app-level edges. */
    public function appToken(): string
    {
        if ($this->appId() === '' || $this->appSecret() === '') {
            throw MetaApiException::of(MetaErrorKind::InvalidRequest, 'META_APP_ID / META_APP_SECRET are not configured');
        }

        return $this->appId().'|'.$this->appSecret();
    }

    public static function appSecretProof(string $token, string $secret): string
    {
        return hash_hmac('sha256', $token, $secret);
    }

    /**
     * @param  array<string, mixed>  $opts  host, token, query, json, form, bearer, noProof, versioned, timeout
     * @return array<string, mixed>
     */
    public function get(string $path, array $opts = []): array
    {
        return $this->request('GET', $path, $opts);
    }

    /**
     * @param  array<string, mixed>  $opts
     * @return array<string, mixed>
     */
    public function post(string $path, array $opts = []): array
    {
        return $this->request('POST', $path, $opts);
    }

    /**
     * @param  array<string, mixed>  $opts
     * @return array<string, mixed>
     */
    public function delete(string $path, array $opts = []): array
    {
        return $this->request('DELETE', $path, $opts);
    }

    /**
     * Builds the URL (version prefix, query, access_token, appsecret_proof).
     *
     * @param  array<string, mixed>  $opts
     */
    public function url(string $path, array $opts = []): string
    {
        $host = (string) ($opts['host'] ?? 'facebook');
        if (str_starts_with($path, 'https://')) {
            $url = $path;
        } else {
            $path = str_starts_with($path, '/') ? $path : '/'.$path;
            $versioned = (bool) ($opts['versioned'] ?? true);
            $url = self::HOSTS[$host].($versioned ? '/'.$this->version() : '').$path;
        }

        $query = array_filter((array) ($opts['query'] ?? []), static fn ($v) => $v !== null);
        $query = array_map(static fn ($v) => is_bool($v) ? ($v ? 'true' : 'false') : $v, $query);
        $token = isset($opts['token']) ? (string) $opts['token'] : null;

        if ($token !== null && ! ($opts['bearer'] ?? false)) {
            $query['access_token'] = $token;
        }
        $isAppToken = $token !== null && str_contains($token, '|');
        if ($token !== null && $host === 'facebook' && ! ($opts['noProof'] ?? false) && ! $isAppToken
            && $this->appSecret() !== '' && str_starts_with($url, self::HOSTS['facebook'])) {
            $query['appsecret_proof'] = self::appSecretProof($token, $this->appSecret());
        }

        if ($query === []) {
            return $url;
        }

        return $url.(str_contains($url, '?') ? '&' : '?').http_build_query($query);
    }

    /**
     * @param  array<string, mixed>  $opts
     * @return array<string, mixed>
     */
    public function request(string $method, string $path, array $opts = []): array
    {
        $attempt = 0;

        while (true) {
            try {
                return $this->once($method, $path, $opts);
            } catch (MetaApiException $e) {
                if ($method !== 'GET' || ! $e->retryable() || $attempt >= $this->getRetries) {
                    throw $e;
                }
                $attempt++;
                $wait = $e->kind === MetaErrorKind::RateLimited
                    ? min(5, max(1, (int) ($e->retryAfterSeconds ?? 1)))
                    : $attempt;
                Sleep::for($wait)->seconds();
            }
        }
    }

    /**
     * Uploads raw bytes (Resumable Upload API: `Authorization: OAuth <token>`, `file_offset: 0`).
     *
     * @return array<string, mixed>
     */
    public function uploadBytes(string $uploadSessionId, string $token, string $bytes): array
    {
        try {
            $response = Http::withHeaders(['Authorization' => 'OAuth '.$token, 'file_offset' => '0'])
                ->timeout(120)
                ->withBody($bytes, 'application/octet-stream')
                ->post(self::HOSTS['facebook'].'/'.$this->version().'/'.$uploadSessionId);
        } catch (ConnectionException $e) {
            throw MetaApiException::of(MetaErrorKind::Timeout, 'Template sample upload failed', previous: $e);
        }

        return $this->handle($response);
    }

    /**
     * Downloads a Meta media URL (WhatsApp media needs `Authorization: Bearer`). Enforces `maxBytes`.
     *
     * @return array{body: string, mime_type: ?string}
     */
    public function download(string $url, ?string $bearer, int $maxBytes): array
    {
        try {
            $request = Http::timeout(60);
            if ($bearer !== null) {
                $request = $request->withToken($bearer);
            }
            $response = $request->get($url);
        } catch (ConnectionException $e) {
            throw MetaApiException::of(MetaErrorKind::Temporary, 'Media download failed', previous: $e);
        }

        if (! $response->successful()) {
            $status = $response->status();
            $kind = match (true) {
                $status === 401 => MetaErrorKind::TokenInvalid,
                $status >= 500 => MetaErrorKind::Temporary,
                default => MetaErrorKind::InvalidRequest,
            };
            throw MetaApiException::of($kind, "Media download HTTP {$status}", $status);
        }

        $body = $response->body();
        if (strlen($body) > $maxBytes) {
            throw MetaApiException::of(MetaErrorKind::InvalidRequest, 'Media too large ('.strlen($body).' bytes)');
        }

        $mime = $response->header('Content-Type');

        return ['body' => $body, 'mime_type' => $mime !== '' ? trim(explode(';', $mime)[0]) : null];
    }

    /**
     * @param  array<string, mixed>  $opts
     * @return array<string, mixed>
     */
    private function once(string $method, string $path, array $opts): array
    {
        $url = $this->url($path, $opts);
        $timeout = (int) ($opts['timeout'] ?? config('services.meta.timeout', 15));

        $request = Http::acceptJson()->timeout($timeout);
        if (($opts['bearer'] ?? false) && isset($opts['token'])) {
            $request = $request->withToken((string) $opts['token']);
        }

        try {
            $response = $this->send($request, $method, $url, $opts);
        } catch (ConnectionException $e) {
            // A POST whose connection dropped may or may not have been applied by Meta: ambiguous.
            $kind = $method === 'GET' ? MetaErrorKind::Temporary : MetaErrorKind::Timeout;
            $p = (string) parse_url($url, PHP_URL_PATH);
            throw MetaApiException::of($kind, "Meta API network error ({$method} {$p})", previous: $e);
        }

        return $this->handle($response);
    }

    /**
     * @param  array<string, mixed>  $opts
     */
    private function send(PendingRequest $request, string $method, string $url, array $opts): Response
    {
        if (isset($opts['json'])) {
            return $request->asJson()->send($method, $url, ['json' => $opts['json']]);
        }
        if (isset($opts['form'])) {
            $form = array_filter((array) $opts['form'], static fn ($v) => $v !== null);

            return $request->asForm()->send($method, $url, ['form_params' => $form]);
        }

        return $request->send($method, $url);
    }

    /**
     * @return array<string, mixed>
     */
    private function handle(Response $response): array
    {
        $json = $response->json();
        if (! is_array($json)) {
            $json = $response->body() === '' ? [] : ['raw' => mb_substr($response->body(), 0, 500)];
        }

        if ($response->successful() && empty($json['error'])) {
            return $json;
        }

        $retryAfter = (int) $response->header('Retry-After');
        if ($retryAfter <= 0) {
            $retryAfter = $this->regainSeconds($response);
        }

        throw MetaApiException::fromResponse(
            $response->status(),
            is_array($json['error'] ?? null) ? $json['error'] : null,
            $retryAfter > 0 ? $retryAfter : null,
        );
    }

    /** `estimated_time_to_regain_access` (minutes) from the usage headers, in seconds. */
    private function regainSeconds(Response $response): int
    {
        $max = 0;
        foreach (['X-Page-Usage', 'X-Business-Use-Case-Usage'] as $header) {
            $decoded = json_decode($response->header($header) ?: 'null', true);
            if (! is_array($decoded)) {
                continue;
            }
            array_walk_recursive($decoded, static function ($v, $k) use (&$max): void {
                if ($k === 'estimated_time_to_regain_access' && is_numeric($v)) {
                    $max = max($max, (int) $v * 60);
                }
            });
        }

        return $max;
    }
}
