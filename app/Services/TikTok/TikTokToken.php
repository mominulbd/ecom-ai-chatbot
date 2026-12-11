<?php

declare(strict_types=1);

namespace App\Services\TikTok;

use App\Services\Meta\Exceptions\MetaApiException;
use App\Services\Meta\Exceptions\MetaErrorKind;
use Carbon\CarbonImmutable;

/**
 * Result of /tt_user/oauth2/token/ or /tt_user/oauth2/refresh_token/. Access tokens live 24 h, refresh tokens
 * one year (TikTok API for Business, Accounts API Authentication). Never serialize or log this object.
 */
final readonly class TikTokToken
{
    /**
     * @param  list<string>  $scopes
     */
    public function __construct(
        public string $accessToken,
        public ?string $refreshToken,
        public string $openId,
        public array $scopes,
        public CarbonImmutable $expiresAt,
        public ?CarbonImmutable $refreshExpiresAt,
    ) {}

    /**
     * @param  array<string, mixed>  $data  The `data` object of the token response
     */
    public static function fromResponse(array $data): self
    {
        $access = (string) ($data['access_token'] ?? '');
        if ($access === '') {
            throw MetaApiException::of(MetaErrorKind::Unknown, 'TikTok did not return an access token');
        }
        $now = CarbonImmutable::now();
        $scope = $data['scope'] ?? '';

        return new self(
            accessToken: $access,
            refreshToken: isset($data['refresh_token']) && $data['refresh_token'] !== '' ? (string) $data['refresh_token'] : null,
            openId: (string) ($data['open_id'] ?? ''),
            scopes: array_values(array_filter(array_map('trim', is_array($scope) ? $scope : explode(',', (string) $scope)))),
            expiresAt: $now->addSeconds((int) ($data['expires_in'] ?? 86400)),
            refreshExpiresAt: isset($data['refresh_token_expires_in']) ? $now->addSeconds((int) $data['refresh_token_expires_in']) : null,
        );
    }

    public function __debugInfo(): array
    {
        return ['openId' => $this->openId, 'scopes' => $this->scopes, 'expiresAt' => $this->expiresAt->toIso8601String()];
    }
}
