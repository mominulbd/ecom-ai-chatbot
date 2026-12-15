<?php

declare(strict_types=1);

namespace App\Actions\Channels;

use App\Enums\ChannelStatus;
use App\Enums\DataDeletionSource;
use App\Enums\DataDeletionStatus;
use App\Models\Channel;
use App\Models\ContactIdentity;
use App\Models\DataDeletionRequest;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Str;
use Throwable;

/**
 * Meta app callbacks (legacy meta-callbacks.service.ts):
 *  - Data deletion: verify `signed_request`, disconnect the user's channels (token wiped), delete their contact
 *    identities, answer {url, confirmation_code}; the status page is `data-deletion.status`.
 *  - Deauthorize: the user removed the app: their channels go needs_reauth (token wiped, issue app_removed).
 */
final class MetaCallbacks
{
    public function __construct(private readonly ChannelStatusUpdater $updater) {}

    /**
     * Parses and verifies a Meta signed_request (HMAC-SHA256 with the app secret, previous secret or IG secret).
     *
     * @return array<string, mixed>|null
     */
    public static function parseSignedRequest(?string $signedRequest): ?array
    {
        if (! is_string($signedRequest) || substr_count($signedRequest, '.') !== 1) {
            return null;
        }
        [$sig, $payload] = explode('.', $signedRequest, 2);
        $decodedSig = self::b64url($sig);
        $data = json_decode((string) self::b64url($payload), true);
        if ($decodedSig === null || ! is_array($data) || strtoupper((string) ($data['algorithm'] ?? '')) !== 'HMAC-SHA256') {
            return null;
        }
        foreach (IngestMetaWebhook::secrets() as $secret) {
            if (hash_equals(hash_hmac('sha256', $payload, $secret, true), $decodedSig)) {
                return $data;
            }
        }

        return null;
    }

    private static function b64url(string $s): ?string
    {
        $d = base64_decode(strtr($s, '-_', '+/').str_repeat('=', (4 - strlen($s) % 4) % 4), true);

        return $d === false ? null : $d;
    }

    /**
     * @param  array<string, mixed>  $data  verified signed_request payload
     * @return array{url: string, confirmation_code: string}
     */
    public function dataDeletion(array $data, DataDeletionSource $source = DataDeletionSource::MetaCallback): array
    {
        $userId = (string) ($data['user_id'] ?? '');
        $code = Str::lower(Str::random(20));

        $request = new DataDeletionRequest([
            'source' => $source,
            'provider_user_id' => $userId,
            'confirmation_code' => $code,
            'status' => DataDeletionStatus::Processing,
            'payload' => ['user_id' => $userId, 'issued_at' => $data['issued_at'] ?? null],
        ]);
        $request->addTimeline('received', 'Signed request verified')->save();

        $this->process($request);

        return ['url' => route('data-deletion.status', ['code' => $code]), 'confirmation_code' => $code];
    }

    /**
     * Runs (or re-runs) the deletion for a request: disconnects the Meta user's live channels (token wiped),
     * deletes their contact identities everywhere, then records what was deleted and the outcome on the
     * request timeline. Idempotent, so the admin console can re-run a failed request.
     */
    public function process(DataDeletionRequest $request): DataDeletionRequest
    {
        $userId = (string) $request->provider_user_id;
        $request->forceFill(['status' => DataDeletionStatus::Processing, 'error' => null])->addTimeline('processing')->save();

        try {
            $workspaceId = $request->workspace_id;
            $channelId = $request->channel_id;
            $channels = 0;
            $identities = 0;
            foreach ($this->channelsOf($userId) as $channel) {
                $workspaceId ??= (string) $channel->workspace_id;
                $channelId ??= (string) $channel->id;
                $channels++;
                $identities += (int) CurrentWorkspace::runAs((string) $channel->workspace_id, function () use ($channel, $userId): int {
                    $channel->forceFill([
                        'status' => ChannelStatus::Disconnected,
                        'disconnected_at' => now(),
                        'access_token' => null,
                        'webhook_subscribed' => false,
                    ])->save();

                    return (int) ContactIdentity::query()->where('external_user_id', $userId)->delete();
                });
            }
            if ($userId !== '') {
                $identities += (int) CurrentWorkspace::bypass(fn () => ContactIdentity::query()->where('external_user_id', $userId)->delete());
            }
            $previous = $request->deleted ?? [];
            $request->forceFill([
                'status' => DataDeletionStatus::Completed,
                'completed_at' => now(),
                'workspace_id' => $workspaceId,
                'channel_id' => $channelId,
                'deleted' => [
                    'channels' => (int) ($previous['channels'] ?? 0) + $channels,
                    'identities' => (int) ($previous['identities'] ?? 0) + $identities,
                ],
            ])->addTimeline('channels_disconnected', (string) $channels)
                ->addTimeline('identities_deleted', (string) $identities)
                ->addTimeline('completed')
                ->save();
        } catch (Throwable $e) {
            report($e);
            $request->forceFill(['status' => DataDeletionStatus::Failed, 'error' => mb_substr($e->getMessage(), 0, 500)])
                ->addTimeline('failed', mb_substr($e->getMessage(), 0, 200))
                ->save();
        }

        return $request;
    }

    /**
     * @param  array<string, mixed>  $data
     */
    public function deauthorize(array $data): int
    {
        $userId = (string) ($data['user_id'] ?? '');
        $n = 0;
        $first = null;
        foreach ($this->channelsOf($userId) as $channel) {
            $first ??= $channel;
            CurrentWorkspace::runAs((string) $channel->workspace_id, fn () => $this->updater->needsReauth($channel, 'app_removed', 'The app was removed on Facebook', true));
            $n++;
        }
        $request = new DataDeletionRequest([
            'source' => DataDeletionSource::MetaDeauthorize,
            'provider_user_id' => $userId,
            'workspace_id' => $first?->workspace_id,
            'channel_id' => $first?->id,
            'confirmation_code' => Str::lower(Str::random(20)),
            'status' => DataDeletionStatus::Completed,
            'payload' => ['user_id' => $userId, 'channels' => $n],
            'deleted' => ['channels' => $n, 'identities' => 0],
            'completed_at' => now(),
        ]);
        $request->addTimeline('received', 'Signed request verified')
            ->addTimeline('channels_reauth', (string) $n)
            ->addTimeline('completed')
            ->save();

        return $n;
    }

    /**
     * Live channels connected by this Meta user (settings.meta_user_id / app_scoped_id, or the IG account id).
     *
     * @return list<Channel>
     */
    private function channelsOf(string $userId): array
    {
        if ($userId === '') {
            return [];
        }

        return CurrentWorkspace::bypass(fn () => array_values(Channel::query()->whereNull('disconnected_at')
            ->where(fn ($q) => $q->where('settings->meta_user_id', $userId)
                ->orWhere('settings->app_scoped_id', $userId)
                ->orWhere(fn ($q) => $q->where('type', 'instagram')->where('external_id', $userId)))
            ->get()->all()));
    }
}
