<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Admin\Channels;

use App\Actions\Channels\ChannelStatusUpdater;
use App\Enums\ActorType;
use App\Enums\ChannelStatus;
use App\Enums\ChannelType;
use App\Models\Channel;
use App\Services\Meta\Exceptions\MetaApiException;
use App\Services\Meta\Exceptions\MetaErrorKind;
use App\Services\Meta\MetaOAuth;
use App\Services\TikTok\TikTokClient;
use App\Support\Audit;
use Illuminate\Support\Facades\Cache;
use Throwable;

/**
 * Admin console · "Force resubscribe" (spec §6.3 #3 and #10): re-registers our app's webhook subscription for
 * one connection, whatever the stored flag says, with the channel's stored token:
 *  - Messenger / FB comments: POST /{page-id}/subscribed_apps with the Messenger and/or `feed` fields
 *    (both when both channels of the Page are live)
 *  - Instagram (Instagram Login): POST /{ig-user-id}/subscribed_apps on graph.instagram.com
 *  - WhatsApp: POST /{waba-id}/subscribed_apps
 *  - TikTok: app-level POST /business/webhook/update/ (COMMENT, plus DIRECT_MESSAGE when it was subscribed before)
 * A token / permission error marks the channel needs_reauth. Always audited with the reason.
 */
final class ResubscribeChannelWebhooks
{
    public const string SUBSCRIBED = 'subscribed';

    public const string NEEDS_REAUTH = 'needs_reauth';

    public const string FAILED = 'failed';

    public function __construct(
        private readonly MetaOAuth $oauth,
        private readonly TikTokClient $tiktok,
        private readonly ChannelStatusUpdater $updater,
    ) {}

    /**
     * @return array{result: 'subscribed'|'needs_reauth'|'failed', fields: list<string>, error: ?string}
     */
    public function handle(Channel $channel, string $reason): array
    {
        $fields = [];
        $error = null;

        try {
            if ($channel->type !== ChannelType::Tiktok && (! is_string($channel->access_token) || $channel->access_token === '')) {
                throw MetaApiException::of(MetaErrorKind::TokenInvalid, 'No stored access token');
            }
            $fields = $this->subscribe($channel);
            $this->updater->apply($channel, ['webhook_subscribed' => true]);
            $result = self::SUBSCRIBED;
        } catch (MetaApiException $e) {
            $error = $e->getMessage();
            if (in_array($e->kind, [MetaErrorKind::TokenInvalid, MetaErrorKind::Permission], true)) {
                $this->updater->needsReauth($channel, 'token_invalid', $e->getMessage());
                $result = self::NEEDS_REAUTH;
            } else {
                $this->updater->recordError($channel, 'Webhook re-subscribe failed: '.$e->getMessage());
                $result = self::FAILED;
            }
        } catch (Throwable $e) {
            $error = class_basename($e);
            $this->updater->recordError($channel, 'Webhook re-subscribe failed: '.$error);
            $result = self::FAILED;
        }

        Audit::record('admin.channel_resubscribed', $channel, [
            'type' => $channel->type->value,
            'result' => $result,
            'fields' => $fields,
            'error' => $error !== null ? mb_substr($error, 0, 300) : null,
        ], reason: $reason, actor: ActorType::PlatformAdmin, workspaceId: (string) $channel->workspace_id);

        return ['result' => $result, 'fields' => $fields, 'error' => $error];
    }

    /**
     * @return list<string> the fields we subscribed
     */
    private function subscribe(Channel $channel): array
    {
        $id = (string) $channel->external_id;
        $token = (string) $channel->access_token;

        switch ($channel->type) {
            case ChannelType::Instagram:
                $fields = MetaOAuth::instagramWebhookFields((bool) ($channel->settings['comments_enabled'] ?? true));
                $this->oauth->subscribeInstagram($id, $token, $fields);

                return $fields;

            case ChannelType::Whatsapp:
                if (blank($channel->external_parent_id)) {
                    throw MetaApiException::of(MetaErrorKind::InvalidRequest, 'The WhatsApp channel has no WABA id');
                }
                $this->oauth->subscribeWaba((string) $channel->external_parent_id, $token);

                return ['messages'];

            case ChannelType::Tiktok:
                if (! $this->tiktok->configured()) {
                    throw MetaApiException::of(MetaErrorKind::InvalidRequest, 'TikTok app is not configured');
                }
                $types = Cache::get('tiktok:webhook:DIRECT_MESSAGE') ? ['COMMENT', 'DIRECT_MESSAGE'] : ['COMMENT'];
                foreach ($types as $type) {
                    $this->tiktok->subscribeWebhook($type, rtrim((string) config('app.url'), '/').'/webhooks/tiktok');
                    Cache::forever('tiktok:webhook:'.$type, true);
                }

                return $types;

            default:
                $fields = MetaOAuth::pageWebhookFields(
                    $this->siblingLive($channel, ChannelType::Messenger),
                    $this->siblingLive($channel, ChannelType::FbComments),
                );
                $this->oauth->subscribePage($id, $token, $fields);

                return $fields;
        }
    }

    /** Messenger and FB comments share one Page subscription: keep the other channel's fields. */
    private function siblingLive(Channel $channel, ChannelType $type): bool
    {
        if ($channel->type === $type) {
            return true;
        }

        return Channel::query()->forWorkspace((string) $channel->workspace_id)
            ->where('type', $type->value)->where('external_id', $channel->external_id)
            ->whereNull('disconnected_at')->where('status', '!=', ChannelStatus::Disconnected->value)->exists();
    }
}
