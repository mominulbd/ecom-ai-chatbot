<?php

declare(strict_types=1);

namespace App\Actions\Channels;

use App\Enums\WebhookStatus;
use App\Jobs\Channels\ProcessMetaEvent;
use App\Models\WebhookEvent;
use App\Services\Meta\WebhookParser;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;

/**
 * Fast path of POST /webhooks/meta (legacy apps/ingest): verify X-Hub-Signature-256 against the current and
 * previous app secret (and the Instagram app secret), dedupe on sha256(provider:rawBody) in the cache and the
 * unique `webhook_events.dedupe_key`, store the raw body, queue ProcessMetaEvent on 'webhooks'.
 * Meta retries on non-2xx, so everything after the signature check answers 200.
 */
final class IngestMetaWebhook
{
    public const string RESULT_INVALID_SIGNATURE = 'invalid_signature';

    public const string RESULT_IGNORED = 'ignored';

    public const string RESULT_DUPLICATE = 'duplicate';

    public const string RESULT_QUEUED = 'queued';

    /**
     * Valid secrets for X-Hub-Signature-256, in order.
     *
     * @return list<string>
     */
    public static function secrets(): array
    {
        return array_values(array_unique(array_filter([
            (string) config('services.meta.app_secret'),
            (string) config('services.meta.app_secret_previous'),
            (string) config('services.meta.instagram_app_secret'),
        ])));
    }

    public static function signatureValid(string $rawBody, ?string $header): bool
    {
        if ($header === null || ! str_starts_with($header, 'sha256=')) {
            return false;
        }
        $given = strtolower(substr($header, 7));
        foreach (self::secrets() as $secret) {
            if (hash_equals(hash_hmac('sha256', $rawBody, $secret), $given)) {
                return true;
            }
        }

        return false;
    }

    /**
     * @return array{result: string, id?: string}
     */
    public function handle(string $rawBody, ?string $signature): array
    {
        if (! self::signatureValid($rawBody, $signature)) {
            Log::warning('channels.webhook.invalid_signature', ['bytes' => strlen($rawBody)]);

            return ['result' => self::RESULT_INVALID_SIGNATURE];
        }

        $body = json_decode($rawBody, true);
        $provider = is_array($body) ? WebhookParser::providerFor($body['object'] ?? null) : null;
        if ($provider === null) {
            return ['result' => self::RESULT_IGNORED];
        }

        $dedupeKey = hash('sha256', $provider->value.':'.$rawBody);
        if (! Cache::add('channels:webhook:'.$dedupeKey, 1, now()->addDay())) {
            return ['result' => self::RESULT_DUPLICATE];
        }

        $event = WebhookEvent::query()->create([
            'provider' => $provider,
            'object' => (string) $body['object'],
            'dedupe_key' => $dedupeKey,
            'signature_ok' => true,
            'body' => $body,
            'status' => WebhookStatus::Received,
            'attempts' => 0,
            'received_at' => now(),
        ]);
        ProcessMetaEvent::dispatch((string) $event->id);

        return ['result' => self::RESULT_QUEUED, 'id' => (string) $event->id];
    }
}
