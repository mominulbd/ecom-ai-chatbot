<?php

declare(strict_types=1);

namespace App\Actions\Channels;

use App\Enums\ChannelStatus;
use App\Enums\ChannelType;
use App\Models\Channel;
use App\Services\Meta\Exceptions\MetaApiException;
use App\Services\Meta\Exceptions\MetaErrorKind;
use App\Services\Meta\MetaOAuth;
use Illuminate\Support\Facades\Crypt;
use Throwable;

/**
 * Live health check of one channel (legacy channel-health.service.ts), run hourly by `channels:health` and
 * on demand from the health sheet:
 *  - token: debug_token (FB/WA) or a /me call (IG); invalid -> needs_reauth; valid again -> active.
 *    Instagram tokens are refreshed when they expire within 7 days.
 *  - webhook: subscription present with our fields; missing -> re-subscribe automatically (`autoResubscribe`).
 *  - permissions: required scopes granted (warn when missing).
 *  - WhatsApp: quality rating, messaging tier, payment method warning, pending number registration retried.
 * Writes `health` + status through ChannelStatusUpdater (broadcasts `channel.updated` on change).
 */
final class CheckChannelHealth
{
    public function __construct(private readonly MetaOAuth $oauth, private readonly ChannelStatusUpdater $updater) {}

    /**
     * @return array<string, mixed> the stored health
     */
    public function handle(Channel $channel, bool $autoResubscribe = true): array
    {
        if ($channel->disconnected_at !== null || $channel->type === ChannelType::Tiktok) {
            return (array) ($channel->health ?? []);
        }

        $checks = [];
        $issue = null;
        $missing = [];
        $status = $channel->status;
        $patch = [];
        $settings = (array) ($channel->settings ?? []);
        $token = $channel->access_token;

        // 1. Token.
        $tokenValid = null;
        if (! is_string($token) || $token === '') {
            $tokenValid = false;
        } else {
            try {
                if ($channel->type === ChannelType::Instagram) {
                    $this->oauth->instagramMe($token);
                    $tokenValid = true;
                    if ($channel->token_expires_at !== null && $channel->token_expires_at->lt(now()->addDays(7))) {
                        $r = $this->oauth->refreshInstagramToken($token);
                        $patch['access_token'] = $token = $r['access_token'];
                        $patch['token_expires_at'] = $r['expires_in'] ? now()->addSeconds($r['expires_in']) : null;
                    }
                } else {
                    $d = $this->oauth->debugToken($token);
                    $tokenValid = $d['is_valid'];
                    if ($d['scopes'] !== []) {
                        $patch['scopes'] = $d['scopes'];
                        $required = match ($channel->type) {
                            ChannelType::Whatsapp => MetaOAuth::REQUIRED_SCOPES['whatsapp'],
                            ChannelType::FbComments => MetaOAuth::REQUIRED_SCOPES['fb_comments'],
                            default => MetaOAuth::REQUIRED_SCOPES['messenger'],
                        };
                        $missing = array_values(array_diff($required, $d['scopes']));
                    }
                    if ($d['expires_at'] !== null) {
                        $patch['token_expires_at'] = $d['expires_at'];
                    }
                }
            } catch (MetaApiException $e) {
                if (in_array($e->kind, [MetaErrorKind::TokenInvalid, MetaErrorKind::Permission], true)) {
                    $tokenValid = false;
                }
            }
        }
        $checks[] = ['key' => 'token', 'status' => $tokenValid === false ? 'fail' : ($tokenValid ? 'ok' : 'warn')];
        if ($tokenValid === false) {
            $issue = 'token_invalid';
            $status = ChannelStatus::NeedsReauth;
        } elseif ($tokenValid === true && in_array($status, [ChannelStatus::NeedsReauth, ChannelStatus::Error], true)) {
            $status = ChannelStatus::Active;
        }

        // 2. Webhook subscription (+ auto re-subscribe).
        if ($tokenValid !== false) {
            $subscribed = $this->webhookState($channel, $token, $autoResubscribe);
            $checks[] = ['key' => 'webhook', 'status' => $subscribed === null ? 'warn' : ($subscribed ? 'ok' : 'fail')];
            if ($subscribed !== null) {
                $patch['webhook_subscribed'] = $subscribed;
            }
            if ($subscribed === false) {
                $issue ??= 'webhook_missing';
            }
        } else {
            $checks[] = ['key' => 'webhook', 'status' => $channel->webhook_subscribed ? 'ok' : 'warn'];
        }

        if ($missing !== []) {
            $checks[] = ['key' => 'permissions', 'status' => 'warn'];
            $issue ??= 'missing_permissions';
        }
        if ($channel->type === ChannelType::Instagram) {
            $checks[] = ['key' => 'message_access', 'status' => in_array('instagram_business_manage_messages', (array) ($patch['scopes'] ?? $channel->scopes ?? []), true) || empty($channel->scopes) ? 'ok' : 'warn'];
        }

        // 3. WhatsApp number.
        if ($channel->type === ChannelType::Whatsapp && $tokenValid !== false) {
            try {
                $phone = $this->oauth->whatsappPhone((string) $channel->external_id, $token);
                $settings['quality_rating'] = $phone['quality_rating'];
                $settings['messaging_tier'] = $phone['messaging_tier'];
                $settings['display_phone_number'] = $phone['display_phone_number'] ?? ($settings['display_phone_number'] ?? null);
                $settings['verified_name'] = $phone['verified_name'] ?? ($settings['verified_name'] ?? null);
            } catch (Throwable) {
                // keep the last known values
            }
            if (($settings['registered'] ?? true) === false && ! empty($settings['encrypted_pin'])) {
                try {
                    $this->oauth->registerPhone((string) $channel->external_id, $token, Crypt::decryptString((string) $settings['encrypted_pin']));
                    $settings['registered'] = true;
                    unset($settings['registration_error']);
                } catch (Throwable) {
                    // retried next hour
                }
            }
            $q = (string) ($settings['quality_rating'] ?? 'UNKNOWN');
            $checks[] = ['key' => 'payment_method', 'status' => ($settings['payment_method'] ?? null) === false ? 'warn' : 'ok'];
            $checks[] = ['key' => 'quality', 'status' => $q === 'RED' ? 'fail' : ($q === 'YELLOW' ? 'warn' : 'ok'), 'value' => $q];
            $patch['settings'] = $settings;
        }

        $health = ['checked_at' => now()->toIso8601String(), 'issue' => $issue, 'missing_scopes' => $missing, 'checks' => $checks];
        $this->updater->recordHealth($channel, $health, $status, $patch);

        return $health;
    }

    /** true = subscribed (possibly just re-subscribed), false = missing, null = could not tell. */
    private function webhookState(Channel $channel, string $token, bool $resubscribe): ?bool
    {
        $id = (string) $channel->external_id;
        try {
            [$sub, $want] = match ($channel->type) {
                ChannelType::Messenger, ChannelType::FbComments => [
                    $this->oauth->pageSubscription($id, $token),
                    MetaOAuth::pageWebhookFields($this->siblingLive($channel, ChannelType::Messenger), $this->siblingLive($channel, ChannelType::FbComments)),
                ],
                ChannelType::Instagram => [
                    $this->oauth->instagramSubscription($id, $token),
                    MetaOAuth::instagramWebhookFields((bool) ($channel->settings['comments_enabled'] ?? true)),
                ],
                ChannelType::Whatsapp => [
                    $this->oauth->wabaSubscription((string) $channel->external_parent_id, $token),
                    ['messages'],
                ],
                default => [null, []],
            };
            if ($sub === null) {
                return null;
            }
            $ok = $sub['subscribed'] && ($channel->type === ChannelType::Whatsapp || array_diff(array_intersect($want, ['messages', 'feed', 'comments']), $sub['fields']) === []);
            if (! $ok && $resubscribe) {
                match ($channel->type) {
                    ChannelType::Instagram => $this->oauth->subscribeInstagram($id, $token, $want),
                    ChannelType::Whatsapp => $this->oauth->subscribeWaba((string) $channel->external_parent_id, $token),
                    default => $this->oauth->subscribePage($id, $token, $want),
                };

                return true;
            }

            return $ok;
        } catch (MetaApiException) {
            return null;
        }
    }

    private function siblingLive(Channel $channel, ChannelType $type): bool
    {
        if ($channel->type === $type) {
            return true;
        }

        return Channel::query()->where('type', $type->value)->where('external_id', $channel->external_id)->whereNull('disconnected_at')->exists();
    }
}
