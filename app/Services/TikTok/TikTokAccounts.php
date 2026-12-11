<?php

declare(strict_types=1);

namespace App\Services\TikTok;

use App\Enums\ChannelStatus;
use App\Enums\ChannelType;
use App\Models\Channel;
use App\Services\Meta\Exceptions\ChannelNeedsReauth;
use App\Services\Meta\Exceptions\MetaApiException;
use App\Services\Meta\Exceptions\MetaErrorKind;
use Closure;
use Illuminate\Support\Facades\Cache;

/**
 * Token lifecycle for TikTok channel rows: refresh the 24 h access token ahead of expiry with the 1-year refresh
 * token, retry a call once after a "token expired" (40102) answer, and flip the channel to needs_reauth when TikTok
 * rejects the authorization (revoked, refresh token expired, missing scope).
 */
class TikTokAccounts
{
    /** Refresh when the access token expires within this many seconds. */
    public const int REFRESH_AHEAD = 3600;

    public function __construct(public readonly TikTokClient $client) {}

    /**
     * Runs $call(accessToken, businessId) with a fresh token. On TokenInvalid it refreshes once and retries; when that
     * still fails the channel is marked needs_reauth and ChannelNeedsReauth is rethrown.
     *
     * @template T
     *
     * @param  Closure(string, string): T  $call
     * @return T
     */
    public function call(Channel $channel, Closure $call): mixed
    {
        $token = $this->accessToken($channel);

        try {
            return $call($token, (string) $channel->external_id);
        } catch (MetaApiException $e) {
            if ($e->metaCode !== TikTokClient::TOKEN_EXPIRED) {
                if ($e instanceof ChannelNeedsReauth) {
                    $this->markNeedsReauth($channel, $e->getMessage());
                }
                throw $e;
            }
        }

        $token = $this->refresh($channel, force: true);

        try {
            return $call($token, (string) $channel->external_id);
        } catch (ChannelNeedsReauth $e) {
            $this->markNeedsReauth($channel, $e->getMessage());
            throw $e;
        }
    }

    public function accessToken(Channel $channel): string
    {
        $this->assertTikTok($channel);
        $token = $channel->access_token;

        if (! is_string($token) || $token === '') {
            $this->markNeedsReauth($channel, 'No TikTok access token');
            throw ChannelNeedsReauth::of(MetaErrorKind::TokenInvalid, 'The TikTok channel has no usable access token');
        }

        if ($channel->token_expires_at === null || $channel->token_expires_at->getTimestamp() - time() > self::REFRESH_AHEAD) {
            return $token;
        }

        return $this->refresh($channel);
    }

    /**
     * Renews the access token (and the rotating refresh token). Serialised per channel with a cache lock so two
     * workers do not both spend the refresh token.
     */
    public function refresh(Channel $channel, bool $force = false): string
    {
        $this->assertTikTok($channel);

        return Cache::lock('tiktok:refresh:'.$channel->id, 30)->block(15, function () use ($channel, $force): string {
            $channel->refresh();
            $current = (string) $channel->access_token;
            if (! $force && $current !== '' && $channel->token_expires_at !== null
                && $channel->token_expires_at->getTimestamp() - time() > self::REFRESH_AHEAD) {
                return $current;
            }

            $refreshToken = $channel->refresh_token;
            if (! is_string($refreshToken) || $refreshToken === '') {
                $this->markNeedsReauth($channel, 'No TikTok refresh token');
                throw ChannelNeedsReauth::of(MetaErrorKind::TokenInvalid, 'The TikTok channel has no refresh token');
            }

            try {
                $token = $this->client->refresh($refreshToken);
            } catch (ChannelNeedsReauth $e) {
                $this->markNeedsReauth($channel, $e->getMessage());
                throw $e;
            }

            $channel->forceFill([
                'access_token' => $token->accessToken,
                'token_expires_at' => $token->expiresAt,
                'refresh_token' => $token->refreshToken ?? $refreshToken,
                'refresh_token_expires_at' => $token->refreshExpiresAt ?? $channel->refresh_token_expires_at,
                'scopes' => $token->scopes !== [] ? $token->scopes : $channel->scopes,
                'status' => $channel->status === ChannelStatus::NeedsReauth ? ChannelStatus::Active : $channel->status,
                'last_error' => null,
                'last_error_at' => null,
            ])->save();

            return $token->accessToken;
        });
    }

    public function markNeedsReauth(Channel $channel, string $reason): void
    {
        if ($channel->status === ChannelStatus::Disconnected) {
            return;
        }
        $channel->forceFill([
            'status' => ChannelStatus::NeedsReauth,
            'last_error' => mb_substr($reason, 0, 500),
            'last_error_at' => now(),
        ])->save();
    }

    private function assertTikTok(Channel $channel): void
    {
        if ($channel->type !== ChannelType::Tiktok) {
            throw MetaApiException::of(MetaErrorKind::InvalidRequest, 'Not a TikTok channel');
        }
    }
}
