<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\TikTok;

use App\Enums\WebhookProvider;
use App\Enums\WebhookStatus;
use App\Http\Controllers\Controller;
use App\Jobs\TikTok\ProcessTikTokWebhook;
use App\Models\WebhookEvent;
use App\Services\TikTok\WebhookSignature;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

/**
 * POST /webhooks/tiktok: one callback URL for the whole developer app (comment.update + Business Messaging events
 * of every authorized account). Verifies `TikTok-Signature`, stores the raw event (deduplicated), queues
 * ProcessTikTokWebhook on `webhooks` and answers 200 fast. TikTok delivers at least once, so duplicates are expected.
 */
class TikTokWebhookController extends Controller
{
    public function __invoke(Request $request): Response
    {
        $raw = $request->getContent();
        $ok = WebhookSignature::verify(
            $request->header('TikTok-Signature'),
            $raw,
            (string) config('services.tiktok.app_secret'),
            (int) config('services.tiktok.webhook_tolerance', 300),
        );
        if (! $ok) {
            Log::warning('tiktok.webhook.bad_signature', ['logid' => $request->header('X-Tt-Logid')]);

            return response('invalid signature', 401);
        }

        $body = json_decode($raw, true, 64, JSON_BIGINT_AS_STRING);
        if (! is_array($body) || empty($body['event'])) {
            return response('invalid payload', 400);
        }

        $dedupe = hash('sha256', $body['event'].'|'.($body['user_openid'] ?? '').'|'.(is_string($body['content'] ?? null) ? $body['content'] : json_encode($body['content'] ?? null)));

        try {
            // Savepoint: on Postgres a failed insert would otherwise abort any surrounding transaction.
            $event = DB::transaction(fn () => WebhookEvent::query()->create([
                'provider' => WebhookProvider::Tiktok,
                'object' => mb_substr((string) $body['event'], 0, 255),
                'dedupe_key' => $dedupe,
                'signature_ok' => true,
                'body' => $body,
                'status' => WebhookStatus::Received,
                'received_at' => now(),
            ]));
        } catch (UniqueConstraintViolationException) {
            return response('duplicate', 200);
        }

        ProcessTikTokWebhook::dispatch((string) $event->id);

        return response('ok', 200);
    }
}
