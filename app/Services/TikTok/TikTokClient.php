<?php

declare(strict_types=1);

namespace App\Services\TikTok;

use App\Services\Meta\Exceptions\MetaApiException;
use App\Services\Meta\Exceptions\MetaErrorKind;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;

/**
 * HTTP client for TikTok API for Business (https://business-api.tiktok.com/open_api/v1.3).
 *
 * Endpoints (official docs, read 2026-12-11; nothing here has run against a real TikTok app yet):
 *   OAuth        POST /tt_user/oauth2/token/ · /tt_user/oauth2/refresh_token/ · /tt_user/oauth2/revoke/ · GET /tt_user/token_info/get/
 *   Account      GET  /business/get/
 *   Videos       GET  /business/video/list/
 *   Comments     GET  /business/comment/list/ · POST /business/comment/reply/create/ · POST /business/comment/hide/
 *   Webhooks     POST /business/webhook/update/ (app level: app_id + secret)
 *   DMs          POST /business/message/send/ (Business Messaging API, needs DSPR approval)
 *
 * Every response is `{code, message, request_id, data}`; `code` (not the HTTP status) decides success (0 / 20001).
 * Failures are thrown as the CHANNELS error type (App\Services\Meta\Exceptions\MetaApiException and its
 * ChannelNeedsReauth / MetaRateLimited subclasses) so the shared outbound jobs treat TikTok like any channel.
 * Tokens are never logged or put into exception messages.
 */
class TikTokClient
{
    /** Return codes (Appendix "Return codes"). */
    public const int TOKEN_EXPIRED = 40102;

    private const array REAUTH_CODES = [40101, 40103, 40104, 40105, 40106, 40107, 40110];

    private const array PERMISSION_CODES = [40001];

    private const array RATE_LIMIT_CODES = [40016, 40100, 40132, 40133];

    private const array INVALID_CODES = [40000, 40002, 40006, 40007, 40008, 40011, 40053];

    public function appId(): string
    {
        return (string) config('services.tiktok.app_id');
    }

    public function appSecret(): string
    {
        return (string) config('services.tiktok.app_secret');
    }

    public function configured(): bool
    {
        return $this->appId() !== '' && $this->appSecret() !== '';
    }

    public function redirectUri(): string
    {
        $uri = (string) config('services.tiktok.redirect_uri');
        if ($uri === '') {
            $uri = rtrim((string) config('app.url'), '/').'/tiktok/callback/';
        }

        // TikTok requires the registered redirect URL to end with "/".
        return str_ends_with($uri, '/') ? $uri : $uri.'/';
    }

    /**
     * @return list<string>
     */
    public function scopes(): array
    {
        return array_values(array_filter(array_map('trim', explode(',', (string) config('services.tiktok.scopes')))));
    }

    /**
     * TikTok account holder authorization URL. `disable_auto_auth=1` forces the consent screen so a seller can
     * pick another account or grant missing scopes.
     */
    public function authorizeUrl(string $state): string
    {
        $base = (string) config('services.tiktok.authorize_url', 'https://www.tiktok.com/v2/auth/authorize/');

        return $base.(str_contains($base, '?') ? '&' : '?').http_build_query([
            'client_key' => $this->appId(),
            'scope' => implode(',', $this->scopes()),
            'response_type' => 'code',
            'redirect_uri' => $this->redirectUri(),
            'state' => $state,
            'disable_auto_auth' => 1,
        ]);
    }

    public function exchangeCode(string $code): TikTokToken
    {
        $data = $this->post('/tt_user/oauth2/token/', [
            'client_id' => $this->appId(),
            'client_secret' => $this->appSecret(),
            'grant_type' => 'authorization_code',
            'auth_code' => $code,
            'redirect_uri' => $this->redirectUri(),
        ]);

        return TikTokToken::fromResponse($data);
    }

    public function refresh(string $refreshToken): TikTokToken
    {
        $data = $this->post('/tt_user/oauth2/refresh_token/', [
            'client_id' => $this->appId(),
            'client_secret' => $this->appSecret(),
            'grant_type' => 'refresh_token',
            'refresh_token' => $refreshToken,
        ]);

        return TikTokToken::fromResponse($data);
    }

    public function revoke(string $accessToken): void
    {
        $this->post('/tt_user/oauth2/revoke/', [
            'client_id' => $this->appId(),
            'client_secret' => $this->appSecret(),
            'access_token' => $accessToken,
        ]);
    }

    /**
     * Scopes the seller actually granted (they can untick some on the consent screen).
     *
     * @return list<string>
     */
    public function grantedScopes(string $accessToken): array
    {
        $data = $this->post('/tt_user/token_info/get/', ['app_id' => $this->appId(), 'access_token' => $accessToken]);
        $scope = $data['scope'] ?? '';

        return array_values(array_filter(array_map('trim', is_array($scope) ? $scope : explode(',', (string) $scope))));
    }

    /**
     * @return array{username: ?string, display_name: ?string, profile_image: ?string}
     */
    public function businessProfile(string $accessToken, string $businessId): array
    {
        $data = $this->get('/business/get/', $accessToken, [
            'business_id' => $businessId,
            'fields' => json_encode(['username', 'display_name', 'profile_image']),
        ]);

        return [
            'username' => isset($data['username']) ? (string) $data['username'] : null,
            'display_name' => isset($data['display_name']) ? (string) $data['display_name'] : null,
            'profile_image' => isset($data['profile_image']) ? (string) $data['profile_image'] : null,
        ];
    }

    /**
     * @return array{videos: list<array<string, mixed>>, cursor: ?int, has_more: bool}
     */
    public function listVideos(string $accessToken, string $businessId, ?int $cursor = null, int $maxCount = 20): array
    {
        $data = $this->get('/business/video/list/', $accessToken, array_filter([
            'business_id' => $businessId,
            'fields' => json_encode(['item_id', 'create_time', 'thumbnail_url', 'share_url', 'caption', 'comments', 'likes', 'video_views']),
            'cursor' => $cursor,
            'max_count' => max(1, min($maxCount, 20)),
        ], static fn ($v) => $v !== null));

        return [
            'videos' => array_values(array_filter((array) ($data['videos'] ?? []), 'is_array')),
            'cursor' => isset($data['cursor']) ? (int) $data['cursor'] : null,
            'has_more' => (bool) ($data['has_more'] ?? false),
        ];
    }

    /**
     * Comments (public and hidden) on an owned video. Pass $commentIds (max 30) to fetch specific ones.
     *
     * @param  list<string>  $commentIds
     * @return array{comments: list<array<string, mixed>>, cursor: ?int, has_more: bool}
     */
    public function listComments(string $accessToken, string $businessId, string $videoId, array $commentIds = [], ?int $cursor = null, int $maxCount = 30): array
    {
        $data = $this->get('/business/comment/list/', $accessToken, array_filter([
            'business_id' => $businessId,
            'video_id' => $videoId,
            'comment_ids' => $commentIds !== [] ? json_encode(array_slice($commentIds, 0, 30)) : null,
            'status' => 'ALL',
            'sort_field' => 'create_time',
            'sort_order' => 'desc',
            'cursor' => $cursor,
            'max_count' => max(1, min($maxCount, 30)),
        ], static fn ($v) => $v !== null));

        return [
            'comments' => array_values(array_filter((array) ($data['comments'] ?? []), 'is_array')),
            'cursor' => isset($data['cursor']) ? (int) $data['cursor'] : null,
            'has_more' => (bool) ($data['has_more'] ?? false),
        ];
    }

    /**
     * Public reply to a comment. Returns the new reply's comment id. Text limit 1,200 characters.
     */
    public function replyToComment(string $accessToken, string $businessId, string $videoId, string $commentId, string $text): string
    {
        $data = $this->post('/business/comment/reply/create/', [
            'business_id' => $businessId,
            'video_id' => $videoId,
            'comment_id' => $commentId,
            'text' => mb_substr($text, 0, 1200),
        ], $accessToken);

        if (empty($data['comment_id'])) {
            throw MetaApiException::of(MetaErrorKind::Unknown, 'TikTok did not return a reply comment id');
        }

        return (string) $data['comment_id'];
    }

    /** Hide or unhide a comment (TikTok never lets us delete other people's comments). */
    public function hideComment(string $accessToken, string $businessId, string $videoId, string $commentId, bool $hide): void
    {
        $this->post('/business/comment/hide/', [
            'business_id' => $businessId,
            'video_id' => $videoId,
            'comment_id' => $commentId,
            'action' => $hide ? 'HIDE' : 'UNHIDE',
        ], $accessToken);
    }

    /**
     * Business Messaging API text message into an existing (user-started) conversation. Returns the message id.
     */
    public function sendText(string $accessToken, string $businessId, string $conversationId, string $text, ?string $replyToMessageId = null): string
    {
        $body = [
            'business_id' => $businessId,
            'recipient_type' => 'CONVERSATION',
            'recipient' => $conversationId,
            'message_type' => 'TEXT',
            'text' => ['body' => $text],
        ];
        if ($replyToMessageId !== null) {
            $body['referenced_message_info'] = ['referenced_message_id' => $replyToMessageId];
        }

        $data = $this->post('/business/message/send/', $body, $accessToken);
        $id = $data['message']['message_id'] ?? $data['message_id'] ?? null;

        return is_scalar($id) ? (string) $id : '';
    }

    /**
     * App-level webhook subscription (covers every authorized account). $eventType: COMMENT | DIRECT_MESSAGE.
     *
     * @return array<string, mixed>
     */
    public function subscribeWebhook(string $eventType, string $callbackUrl): array
    {
        return $this->post('/business/webhook/update/', [
            'app_id' => $this->appId(),
            'secret' => $this->appSecret(),
            'event_type' => $eventType,
            'callback_url' => $callbackUrl,
        ]);
    }

    /**
     * @param  array<string, mixed>  $query
     * @return array<string, mixed>
     */
    public function get(string $path, string $accessToken, array $query = []): array
    {
        return $this->send('GET', $path, $query, $accessToken);
    }

    /**
     * @param  array<string, mixed>  $body
     * @return array<string, mixed>
     */
    public function post(string $path, array $body, ?string $accessToken = null): array
    {
        return $this->send('POST', $path, $body, $accessToken);
    }

    public function url(string $path): string
    {
        $base = rtrim((string) config('services.tiktok.api_base', 'https://business-api.tiktok.com/open_api'), '/');
        $version = trim((string) config('services.tiktok.api_version', 'v1.3'), '/');

        return $base.'/'.$version.'/'.ltrim($path, '/');
    }

    /**
     * @param  array<string, mixed>  $payload
     * @return array<string, mixed>
     */
    private function send(string $method, string $path, array $payload, ?string $accessToken): array
    {
        $request = Http::acceptJson()
            ->timeout((int) config('services.tiktok.timeout', 15))
            ->withUserAgent('EcomAIChat/1.0');
        if ($accessToken !== null) {
            $request = $request->withHeaders(['Access-Token' => $accessToken]);
        }

        try {
            /** @var Response $response */
            $response = $method === 'GET'
                ? $request->get($this->url($path), $payload)
                : $request->asJson()->post($this->url($path), $payload);
        } catch (ConnectionException $e) {
            throw MetaApiException::of(MetaErrorKind::Timeout, 'TikTok API unreachable: '.class_basename($e), previous: $e);
        }

        $json = $response->json();
        if (! is_array($json)) {
            throw MetaApiException::of(
                MetaApiException::classify($response->status(), null, null),
                "TikTok API returned HTTP {$response->status()} without a JSON body",
                $response->status(),
            );
        }

        $code = isset($json['code']) && is_numeric($json['code']) ? (int) $json['code'] : null;
        if (($code === 0 || $code === 20001) && $response->successful()) {
            return is_array($json['data'] ?? null) ? $json['data'] : [];
        }

        $message = mb_substr((string) ($json['message'] ?? "TikTok API request failed with HTTP {$response->status()}"), 0, 500);

        throw MetaApiException::of(self::classify($response->status(), $code), "TikTok: {$message}", $response->status(), $code);
    }

    public static function classify(int $httpStatus, ?int $code): MetaErrorKind
    {
        return match (true) {
            $code === self::TOKEN_EXPIRED, $code !== null && in_array($code, self::REAUTH_CODES, true) => MetaErrorKind::TokenInvalid,
            $code !== null && in_array($code, self::PERMISSION_CODES, true) => MetaErrorKind::Permission,
            $code !== null && in_array($code, self::RATE_LIMIT_CODES, true), $httpStatus === 429 => MetaErrorKind::RateLimited,
            $code !== null && in_array($code, self::INVALID_CODES, true) => MetaErrorKind::InvalidRequest,
            $code !== null && $code >= 50000 && $code < 60000, $httpStatus >= 500 => MetaErrorKind::Temporary,
            $httpStatus === 401 => MetaErrorKind::TokenInvalid,
            $httpStatus === 403 => MetaErrorKind::Permission,
            $httpStatus >= 400 => MetaErrorKind::InvalidRequest,
            default => MetaErrorKind::Unknown,
        };
    }
}
