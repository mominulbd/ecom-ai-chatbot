<?php

declare(strict_types=1);

namespace App\Actions\TikTok;

use App\Enums\ChannelStatus;
use App\Enums\ChannelType;
use App\Exceptions\DomainException;
use App\Jobs\TikTok\SyncTikTokComments;
use App\Models\Channel;
use App\Models\Workspace;
use App\Services\Meta\Exceptions\MetaApiException;
use App\Services\TikTok\TikTokClient;
use App\Support\Audit;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Throwable;

/**
 * OAuth callback: validates the one-time state, exchanges the auth code (valid 10 minutes, single use) at
 * /tt_user/oauth2/token/, reads the account profile and stores a `tiktok` channel row with encrypted tokens.
 *
 * channels.external_id = open_id (TikTok's "business_id"), username/name/picture from /business/get/.
 */
final class CompleteTikTokConnection
{
    public function __construct(private readonly TikTokClient $client) {}

    /**
     * @return array{channel: Channel, source: string, created: bool}
     */
    public function handle(?string $state, ?string $code, ?string $error = null): array
    {
        $ctx = $state ? Cache::pull(StartTikTokConnection::cacheKey($state)) : null;
        if (! is_array($ctx) || empty($ctx['workspace_id'])) {
            throw DomainException::make('TIKTOK_STATE_INVALID', __('tiktok.errors.state_invalid'), 422);
        }
        if ($error !== null && $error !== '') {
            throw DomainException::make('TIKTOK_AUTH_CANCELLED', __('tiktok.errors.auth_cancelled'), 422);
        }
        if ($code === null || $code === '') {
            throw DomainException::make('TIKTOK_AUTH_CODE_MISSING', __('tiktok.errors.auth_code_missing'), 422);
        }

        $workspace = Workspace::query()->whereKey($ctx['workspace_id'])->firstOrFail();

        try {
            $token = $this->client->exchangeCode($code);
        } catch (MetaApiException $e) {
            report($e);
            throw DomainException::make('TIKTOK_TOKEN_EXCHANGE_FAILED', __('tiktok.errors.token_exchange_failed'), 502);
        }
        if ($token->openId === '') {
            throw DomainException::make('TIKTOK_TOKEN_EXCHANGE_FAILED', __('tiktok.errors.token_exchange_failed'), 502);
        }

        $profile = ['username' => null, 'display_name' => null, 'profile_image' => null];
        try {
            $profile = $this->client->businessProfile($token->accessToken, $token->openId);
        } catch (Throwable $e) {
            report($e);
        }

        // An account can be live in one workspace only (channels_external_live_uq).
        $elsewhere = CurrentWorkspace::bypass(fn () => Channel::query()
            ->where('type', ChannelType::Tiktok)
            ->where('external_id', $token->openId)
            ->whereNull('disconnected_at')
            ->where('workspace_id', '!=', $workspace->id)
            ->exists());
        if ($elsewhere) {
            throw DomainException::make('TIKTOK_CONNECTED_ELSEWHERE', __('tiktok.errors.connected_elsewhere'), 409);
        }

        return CurrentWorkspace::runAs($workspace, function () use ($token, $profile, $ctx): array {
            [$channel, $created] = DB::transaction(function () use ($token, $profile, $ctx): array {
                $channel = Channel::query()
                    ->where('type', ChannelType::Tiktok)
                    ->where('external_id', $token->openId)
                    ->latest('created_at')
                    ->first();
                $created = $channel === null;
                $channel ??= new Channel(['type' => ChannelType::Tiktok, 'external_id' => $token->openId]);

                $username = $profile['username'] ? ltrim((string) $profile['username'], '@') : null;
                $settings = (array) ($channel->settings ?? []);
                $channel->fill([
                    'name' => $profile['display_name'] ?: ($username ? '@'.$username : 'TikTok'),
                    'username' => $username,
                    'picture_url' => $profile['profile_image'],
                    'status' => ChannelStatus::Active,
                    'access_token' => $token->accessToken,
                    'token_expires_at' => $token->expiresAt,
                    'refresh_token' => $token->refreshToken,
                    'refresh_token_expires_at' => $token->refreshExpiresAt,
                    'scopes' => $token->scopes,
                    'webhook_subscribed' => (bool) Cache::get('tiktok:webhook:COMMENT', false),
                    'settings' => $settings + ['comment_reply_mode' => 'draft', 'notify_dm_available' => true],
                    'connected_by' => $ctx['user_id'] ?? null,
                    'connected_at' => now(),
                    'disconnected_at' => null,
                    'last_error' => null,
                    'last_error_at' => null,
                ]);
                if ($created) {
                    $channel->ai_enabled = true;
                }
                $channel->save();

                Audit::record($created ? 'tiktok.connected' : 'tiktok.reconnected', $channel, ['scopes' => $token->scopes]);

                return [$channel, $created];
            });

            SyncTikTokComments::dispatch((string) $channel->workspace_id, (string) $channel->id)->afterCommit();

            return ['channel' => $channel, 'source' => (string) ($ctx['source'] ?? 'web'), 'created' => $created];
        });
    }
}
