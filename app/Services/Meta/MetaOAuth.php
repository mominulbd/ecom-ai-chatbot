<?php

declare(strict_types=1);

namespace App\Services\Meta;

use App\Services\Meta\Exceptions\MetaApiException;
use App\Services\Meta\Exceptions\MetaErrorKind;
use Carbon\CarbonImmutable;

/**
 * Meta connect flows and asset management (legacy oauth.ts):
 *  - Facebook Login for Business (Pages): dialog URL, code exchange, long-lived user token, pages + page tokens,
 *    Page webhook subscription.
 *  - Instagram API with Instagram Login: authorize URL, code exchange, 60-day token + refresh, profile, subscription.
 *  - WhatsApp Embedded Signup: code -> business token, WABA/phone lookup, WABA subscription, number registration,
 *    Coexistence sync requests.
 *  - debug_token for health checks.
 */
class MetaOAuth
{
    public const array FACEBOOK_LOGIN_SCOPES = ['pages_show_list', 'pages_messaging', 'pages_manage_metadata', 'pages_read_engagement', 'pages_manage_engagement', 'pages_read_user_content', 'business_management'];

    public const array INSTAGRAM_LOGIN_SCOPES = ['instagram_business_basic', 'instagram_business_manage_messages', 'instagram_business_manage_comments'];

    public const array REQUIRED_SCOPES = [
        'messenger' => ['pages_messaging', 'pages_manage_metadata', 'pages_show_list'],
        'fb_comments' => ['pages_read_engagement', 'pages_manage_engagement', 'pages_read_user_content', 'pages_manage_metadata'],
        'instagram' => ['instagram_business_basic', 'instagram_business_manage_messages'],
        'instagram_comments' => ['instagram_business_manage_comments'],
        'whatsapp' => ['whatsapp_business_messaging', 'whatsapp_business_management'],
    ];

    public const array MESSENGER_WEBHOOK_FIELDS = ['messages', 'messaging_postbacks', 'message_echoes', 'message_reads', 'message_deliveries', 'message_reactions', 'messaging_referrals', 'messaging_optins', 'messaging_handovers', 'standby'];

    public const array COMMENTS_WEBHOOK_FIELDS = ['feed'];

    public const array INSTAGRAM_WEBHOOK_FIELDS = ['messages', 'messaging_postbacks', 'messaging_seen', 'message_reactions', 'messaging_referral', 'messaging_optins', 'messaging_handover', 'standby'];

    public const array INSTAGRAM_COMMENT_WEBHOOK_FIELDS = ['comments', 'live_comments'];

    public function __construct(private readonly GraphClient $graph) {}

    /**
     * @return list<string>
     */
    public static function pageWebhookFields(bool $messenger, bool $comments): array
    {
        return [...($messenger ? self::MESSENGER_WEBHOOK_FIELDS : []), ...($comments ? self::COMMENTS_WEBHOOK_FIELDS : [])];
    }

    /**
     * @return list<string>
     */
    public static function instagramWebhookFields(bool $comments): array
    {
        return [...self::INSTAGRAM_WEBHOOK_FIELDS, ...($comments ? self::INSTAGRAM_COMMENT_WEBHOOK_FIELDS : [])];
    }

    public function facebookConfigured(): bool
    {
        return $this->graph->appId() !== '' && $this->graph->appSecret() !== '';
    }

    public function instagramConfigured(): bool
    {
        return $this->graph->instagramAppId() !== '' && $this->graph->instagramAppSecret() !== '';
    }

    private function requireApp(): void
    {
        if (! $this->facebookConfigured()) {
            throw MetaApiException::of(MetaErrorKind::InvalidRequest, 'Meta app is not configured (META_APP_ID / META_APP_SECRET)');
        }
    }

    private function requireInstagramApp(): void
    {
        if (! $this->instagramConfigured()) {
            throw MetaApiException::of(MetaErrorKind::InvalidRequest, 'Instagram app is not configured (INSTAGRAM_APP_ID / INSTAGRAM_APP_SECRET)');
        }
    }

    /* ------------------------------ Facebook Login ------------------------------ */

    /** Facebook Login for Business dialog. Prefers the FLB configuration id; falls back to scopes. */
    public function facebookLoginUrl(string $redirectUri, string $state, ?string $configId = null): string
    {
        $this->requireApp();
        $q = ['client_id' => $this->graph->appId(), 'redirect_uri' => $redirectUri, 'state' => $state, 'response_type' => 'code'];
        if ($configId) {
            $q += ['config_id' => $configId, 'override_default_response_type' => 'true'];
        } else {
            $q += ['scope' => implode(',', self::FACEBOOK_LOGIN_SCOPES), 'auth_type' => 'rerequest'];
        }

        return 'https://www.facebook.com/'.$this->graph->version().'/dialog/oauth?'.http_build_query($q);
    }

    /**
     * Exchanges an OAuth code. `redirectUri` must equal the dialog's; omit it for JS SDK (Embedded Signup) codes.
     *
     * @return array{access_token: string, expires_in: ?int}
     */
    public function exchangeFacebookCode(string $code, ?string $redirectUri = null): array
    {
        $this->requireApp();
        $r = $this->graph->get('/oauth/access_token', ['query' => [
            'client_id' => $this->graph->appId(), 'client_secret' => $this->graph->appSecret(), 'code' => $code, 'redirect_uri' => $redirectUri,
        ]]);
        if (empty($r['access_token'])) {
            throw MetaApiException::of(MetaErrorKind::TokenInvalid, 'Meta did not return an access token');
        }

        return ['access_token' => (string) $r['access_token'], 'expires_in' => isset($r['expires_in']) ? (int) $r['expires_in'] : null];
    }

    /** Short-lived user token -> long-lived (~60 days). Page tokens fetched with it don't expire. */
    public function longLivedUserToken(string $shortToken): string
    {
        $this->requireApp();
        $r = $this->graph->get('/oauth/access_token', ['query' => [
            'grant_type' => 'fb_exchange_token', 'client_id' => $this->graph->appId(), 'client_secret' => $this->graph->appSecret(), 'fb_exchange_token' => $shortToken,
        ]]);
        if (empty($r['access_token'])) {
            throw MetaApiException::of(MetaErrorKind::TokenInvalid, 'Meta did not return a long-lived token');
        }

        return (string) $r['access_token'];
    }

    /**
     * @return array{id: string, name: ?string}
     */
    public function facebookMe(string $userToken): array
    {
        $r = $this->graph->get('/me', ['token' => $userToken, 'query' => ['fields' => 'id,name']]);
        if (empty($r['id'])) {
            throw MetaApiException::of(MetaErrorKind::Unknown, 'Meta did not return the user id');
        }

        return ['id' => (string) $r['id'], 'name' => $r['name'] ?? null];
    }

    /**
     * @return list<string>
     */
    public function grantedPermissions(string $userToken): array
    {
        $r = $this->graph->get('/me/permissions', ['token' => $userToken]);

        return array_values(array_map(static fn ($p) => (string) $p['permission'], array_filter((array) ($r['data'] ?? []), static fn ($p) => ($p['status'] ?? null) === 'granted' && ! empty($p['permission']))));
    }

    /**
     * Pages the user granted, with Page tokens and linked Instagram accounts.
     *
     * @return list<array{id: string, name: string, category: ?string, picture_url: ?string, access_token: ?string, tasks: list<string>, instagram: array{ig_user_id: string, username: string}|null}>
     */
    public function listPages(string $userToken): array
    {
        $pages = [];
        $next = null;
        for ($i = 0; $i < 5; $i++) {
            $r = $next !== null
                ? $this->graph->get($next)
                : $this->graph->get('/me/accounts', ['token' => $userToken, 'query' => [
                    'fields' => 'id,name,category,access_token,tasks,picture.type(large){url},instagram_business_account{id,username}', 'limit' => 100,
                ]]);
            foreach ((array) ($r['data'] ?? []) as $p) {
                if (empty($p['id'])) {
                    continue;
                }
                $ig = $p['instagram_business_account'] ?? null;
                $pages[] = [
                    'id' => (string) $p['id'],
                    'name' => (string) ($p['name'] ?? $p['id']),
                    'category' => $p['category'] ?? null,
                    'picture_url' => $p['picture']['data']['url'] ?? null,
                    'access_token' => $p['access_token'] ?? null,
                    'tasks' => array_values((array) ($p['tasks'] ?? [])),
                    'instagram' => ! empty($ig['id']) ? ['ig_user_id' => (string) $ig['id'], 'username' => (string) ($ig['username'] ?? '')] : null,
                ];
            }
            $next = $r['paging']['next'] ?? null;
            if (! $next) {
                break;
            }
        }

        return $pages;
    }

    /**
     * @param  list<string>  $fields
     */
    public function subscribePage(string $pageId, string $pageToken, array $fields): void
    {
        if ($fields === []) {
            $this->unsubscribePage($pageId, $pageToken);

            return;
        }
        $r = $this->graph->post('/'.$pageId.'/subscribed_apps', ['token' => $pageToken, 'query' => ['subscribed_fields' => implode(',', $fields)]]);
        if (($r['success'] ?? true) === false) {
            throw MetaApiException::of(MetaErrorKind::Unknown, 'Page webhook subscription was not accepted');
        }
    }

    public function unsubscribePage(string $pageId, string $pageToken): void
    {
        $this->graph->delete('/'.$pageId.'/subscribed_apps', ['token' => $pageToken]);
    }

    /**
     * @return array{subscribed: bool, fields: list<string>}
     */
    public function pageSubscription(string $pageId, string $pageToken): array
    {
        $r = $this->graph->get('/'.$pageId.'/subscribed_apps', ['token' => $pageToken]);
        foreach ((array) ($r['data'] ?? []) as $app) {
            if ((string) ($app['id'] ?? '') === $this->graph->appId()) {
                return ['subscribed' => true, 'fields' => array_values((array) ($app['subscribed_fields'] ?? []))];
            }
        }

        return ['subscribed' => false, 'fields' => []];
    }

    /* ------------------------------ Instagram Login ------------------------------ */

    public function instagramLoginUrl(string $redirectUri, string $state): string
    {
        $this->requireInstagramApp();

        return 'https://www.instagram.com/oauth/authorize?'.http_build_query([
            'client_id' => $this->graph->instagramAppId(),
            'redirect_uri' => $redirectUri,
            'response_type' => 'code',
            'scope' => implode(',', self::INSTAGRAM_LOGIN_SCOPES),
            'state' => $state,
            'enable_fb_login' => '0',
            'force_authentication' => '1',
        ]);
    }

    /**
     * @return array{access_token: string, user_id: string, permissions: list<string>}
     */
    public function exchangeInstagramCode(string $code, string $redirectUri): array
    {
        $this->requireInstagramApp();
        $r = $this->graph->post('https://api.instagram.com/oauth/access_token', ['form' => [
            'client_id' => $this->graph->instagramAppId(),
            'client_secret' => $this->graph->instagramAppSecret(),
            'grant_type' => 'authorization_code',
            'redirect_uri' => $redirectUri,
            'code' => (string) preg_replace('/#_$/', '', $code),
        ]]);
        $row = $r['data'][0] ?? $r;
        if (empty($row['access_token']) || ! isset($row['user_id'])) {
            throw MetaApiException::of(MetaErrorKind::TokenInvalid, 'Instagram did not return an access token');
        }
        $perms = $row['permissions'] ?? [];

        return [
            'access_token' => (string) $row['access_token'],
            'user_id' => (string) $row['user_id'],
            'permissions' => is_array($perms) ? array_values(array_map('strval', $perms)) : array_values(array_filter(array_map('trim', explode(',', (string) $perms)))),
        ];
    }

    /**
     * @return array{access_token: string, expires_in: ?int}
     */
    public function instagramLongLivedToken(string $shortToken): array
    {
        $this->requireInstagramApp();
        $r = $this->graph->get('/access_token', ['host' => 'instagram', 'versioned' => false, 'query' => [
            'grant_type' => 'ig_exchange_token', 'client_secret' => $this->graph->instagramAppSecret(), 'access_token' => $shortToken,
        ]]);
        if (empty($r['access_token'])) {
            throw MetaApiException::of(MetaErrorKind::TokenInvalid, 'Instagram did not return a long-lived token');
        }

        return ['access_token' => (string) $r['access_token'], 'expires_in' => isset($r['expires_in']) ? (int) $r['expires_in'] : null];
    }

    /**
     * Refreshes a long-lived IG token (>= 24 h old, unexpired).
     *
     * @return array{access_token: string, expires_in: ?int}
     */
    public function refreshInstagramToken(string $token): array
    {
        $r = $this->graph->get('/refresh_access_token', ['host' => 'instagram', 'versioned' => false, 'query' => [
            'grant_type' => 'ig_refresh_token', 'access_token' => $token,
        ]]);
        if (empty($r['access_token'])) {
            throw MetaApiException::of(MetaErrorKind::TokenInvalid, 'Instagram did not return a refreshed token');
        }

        return ['access_token' => (string) $r['access_token'], 'expires_in' => isset($r['expires_in']) ? (int) $r['expires_in'] : null];
    }

    /**
     * @return array{user_id: string, app_scoped_id: ?string, username: string, name: ?string, picture_url: ?string, account_type: ?string}
     *
     * @throws MetaApiException
     */
    public function instagramMe(string $token): array
    {
        $r = $this->graph->get('/me', ['host' => 'instagram', 'token' => $token, 'bearer' => true, 'query' => [
            'fields' => 'id,user_id,username,name,profile_picture_url,account_type',
        ]]);
        $userId = isset($r['user_id']) ? (string) $r['user_id'] : (isset($r['id']) ? (string) $r['id'] : null);
        if ($userId === null) {
            throw MetaApiException::of(MetaErrorKind::Unknown, 'Instagram did not return the account id');
        }

        return [
            'user_id' => $userId,
            'app_scoped_id' => isset($r['id']) ? (string) $r['id'] : null,
            'username' => (string) ($r['username'] ?? ''),
            'name' => $r['name'] ?? null,
            'picture_url' => $r['profile_picture_url'] ?? null,
            'account_type' => $r['account_type'] ?? null,
        ];
    }

    /**
     * @param  list<string>  $fields
     */
    public function subscribeInstagram(string $igUserId, string $token, array $fields): void
    {
        $r = $this->graph->post('/'.$igUserId.'/subscribed_apps', ['host' => 'instagram', 'token' => $token, 'bearer' => true, 'query' => ['subscribed_fields' => implode(',', $fields)]]);
        if (($r['success'] ?? true) === false) {
            throw MetaApiException::of(MetaErrorKind::Unknown, 'Instagram webhook subscription was not accepted');
        }
    }

    public function unsubscribeInstagram(string $igUserId, string $token): void
    {
        $this->graph->delete('/'.$igUserId.'/subscribed_apps', ['host' => 'instagram', 'token' => $token, 'bearer' => true]);
    }

    /**
     * @return array{subscribed: bool, fields: list<string>}
     */
    public function instagramSubscription(string $igUserId, string $token): array
    {
        $r = $this->graph->get('/'.$igUserId.'/subscribed_apps', ['host' => 'instagram', 'token' => $token, 'bearer' => true]);
        $rows = (array) ($r['data'] ?? []);
        $ours = null;
        foreach ($rows as $row) {
            $id = (string) ($row['id'] ?? '');
            if ($id === '' || $id === $this->graph->instagramAppId() || $id === $this->graph->appId()) {
                $ours = $row;
                break;
            }
        }
        $ours ??= $rows[0] ?? null;
        $fields = array_values((array) ($ours['subscribed_fields'] ?? []));

        return ['subscribed' => $ours !== null && $fields !== [], 'fields' => $fields];
    }

    /* --------------------------- WhatsApp Embedded Signup --------------------------- */

    /**
     * @return array{id: string, name: ?string, currency: ?string, timezone_id: ?string}
     */
    public function whatsappAccount(string $wabaId, string $token): array
    {
        $r = $this->graph->get('/'.$wabaId, ['token' => $token, 'query' => ['fields' => 'id,name,currency,timezone_id']]);

        return ['id' => (string) ($r['id'] ?? $wabaId), 'name' => $r['name'] ?? null, 'currency' => $r['currency'] ?? null, 'timezone_id' => isset($r['timezone_id']) ? (string) $r['timezone_id'] : null];
    }

    /**
     * @return array{id: string, display_phone_number: ?string, verified_name: ?string, quality_rating: string, messaging_tier: ?string, name_status: ?string, is_on_biz_app: ?bool}
     */
    public function whatsappPhone(string $phoneNumberId, string $token): array
    {
        $r = $this->graph->get('/'.$phoneNumberId, ['token' => $token, 'query' => [
            'fields' => 'id,display_phone_number,verified_name,quality_rating,messaging_limit_tier,platform_type,code_verification_status,name_status,is_on_biz_app',
        ]]);

        return [
            'id' => (string) ($r['id'] ?? $phoneNumberId),
            'display_phone_number' => $r['display_phone_number'] ?? null,
            'verified_name' => $r['verified_name'] ?? null,
            'quality_rating' => WhatsappTemplates::normalizeQuality($r['quality_rating'] ?? null),
            'messaging_tier' => $r['messaging_limit_tier'] ?? null,
            'name_status' => $r['name_status'] ?? null,
            'is_on_biz_app' => isset($r['is_on_biz_app']) ? (bool) $r['is_on_biz_app'] : null,
        ];
    }

    public function subscribeWaba(string $wabaId, string $token): void
    {
        $r = $this->graph->post('/'.$wabaId.'/subscribed_apps', ['token' => $token]);
        if (($r['success'] ?? true) === false) {
            throw MetaApiException::of(MetaErrorKind::Unknown, 'WABA webhook subscription was not accepted');
        }
    }

    public function unsubscribeWaba(string $wabaId, string $token): void
    {
        $this->graph->delete('/'.$wabaId.'/subscribed_apps', ['token' => $token]);
    }

    /**
     * @return array{subscribed: bool, fields: list<string>}
     */
    public function wabaSubscription(string $wabaId, string $token): array
    {
        $r = $this->graph->get('/'.$wabaId.'/subscribed_apps', ['token' => $token]);
        foreach ((array) ($r['data'] ?? []) as $app) {
            if ((string) ($app['whatsapp_business_api_data']['id'] ?? '') === $this->graph->appId()) {
                return ['subscribed' => true, 'fields' => ['messages']];
            }
        }

        return ['subscribed' => false, 'fields' => []];
    }

    /** Registers a Cloud API number with a 6-digit two-step PIN (never for Coexistence numbers). */
    public function registerPhone(string $phoneNumberId, string $token, string $pin): void
    {
        if (! preg_match('/^\d{6}$/', $pin)) {
            throw MetaApiException::of(MetaErrorKind::InvalidRequest, 'PIN must be 6 digits');
        }
        $this->graph->post('/'.$phoneNumberId.'/register', ['token' => $token, 'json' => ['messaging_product' => 'whatsapp', 'pin' => $pin]]);
    }

    /** Coexistence: contacts sync ("smb_app_state_sync") or 6-month history ("history"); once, within 24 h. */
    public function requestCoexistenceSync(string $phoneNumberId, string $token, string $syncType): ?string
    {
        $r = $this->graph->post('/'.$phoneNumberId.'/smb_app_data', ['token' => $token, 'json' => ['messaging_product' => 'whatsapp', 'sync_type' => $syncType]]);

        return isset($r['request_id']) ? (string) $r['request_id'] : null;
    }

    /* ---------------------------------- debug ---------------------------------- */

    /**
     * @return array{is_valid: bool, app_id: ?string, type: ?string, user_id: ?string, expires_at: ?CarbonImmutable, scopes: list<string>, error: ?string}
     *
     * @throws MetaApiException
     */
    public function debugToken(string $inputToken): array
    {
        $r = $this->graph->get('/debug_token', ['token' => $this->graph->appToken(), 'query' => ['input_token' => $inputToken], 'noProof' => true]);
        $d = (array) ($r['data'] ?? []);
        $exp = isset($d['expires_at']) && (int) $d['expires_at'] > 0 ? CarbonImmutable::createFromTimestamp((int) $d['expires_at']) : null;

        return [
            'is_valid' => ($d['is_valid'] ?? false) === true,
            'app_id' => isset($d['app_id']) ? (string) $d['app_id'] : null,
            'type' => $d['type'] ?? null,
            'user_id' => isset($d['user_id']) ? (string) $d['user_id'] : null,
            'expires_at' => $exp,
            'scopes' => array_values((array) ($d['scopes'] ?? [])),
            'error' => $d['error']['message'] ?? null,
        ];
    }
}
