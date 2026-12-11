<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Channels;

use App\Actions\Channels\IngestMetaWebhook;
use App\Actions\Channels\MetaCallbacks;
use App\Enums\DataDeletionStatus;
use App\Http\Controllers\Controller;
use App\Models\DataDeletionRequest;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Inertia\Inertia;
use Inertia\Response as InertiaResponse;

/**
 * Public Meta endpoints (no session, no CSRF): webhook handshake + ingest, data deletion, deauthorize.
 */
class MetaWebhookController extends Controller
{
    /** GET /webhooks/meta: subscription handshake. */
    public function verify(Request $r): Response
    {
        $expected = (string) config('services.meta.webhook_verify_token');
        $token = (string) $r->query('hub_verify_token', $r->query('hub.verify_token', ''));
        $mode = (string) $r->query('hub_mode', $r->query('hub.mode', ''));
        if ($mode === 'subscribe' && $expected !== '' && hash_equals($expected, $token)) {
            return response((string) $r->query('hub_challenge', $r->query('hub.challenge', '')), 200, ['Content-Type' => 'text/plain']);
        }

        return response('Forbidden', 403);
    }

    /** POST /webhooks/meta: verify, store, queue; answers fast. */
    public function receive(Request $r, IngestMetaWebhook $ingest): Response
    {
        $result = $ingest->handle($r->getContent(), $r->header('X-Hub-Signature-256'));
        if ($result['result'] === IngestMetaWebhook::RESULT_INVALID_SIGNATURE) {
            return response('Invalid signature', 401);
        }

        return response('EVENT_RECEIVED', 200, ['Content-Type' => 'text/plain']);
    }

    /** POST /meta/data-deletion (Meta "Data Deletion Request Callback"). */
    public function dataDeletion(Request $r, MetaCallbacks $callbacks): JsonResponse
    {
        $data = MetaCallbacks::parseSignedRequest($r->input('signed_request'));
        if ($data === null) {
            return response()->json(['error' => 'invalid signed_request'], 400);
        }

        return response()->json($callbacks->dataDeletion($data));
    }

    /** POST /meta/deauthorize (Meta "Deauthorize Callback URL"). */
    public function deauthorize(Request $r, MetaCallbacks $callbacks): JsonResponse
    {
        $data = MetaCallbacks::parseSignedRequest($r->input('signed_request'));
        if ($data === null) {
            return response()->json(['error' => 'invalid signed_request'], 400);
        }
        $callbacks->deauthorize($data);

        return response()->json(['ok' => true]);
    }

    /**
     * Public status page for a deletion confirmation code. The page component is built by the workspace
     * feature (`workspace/public/data-deletion-status`).
     */
    public function status(Request $r): InertiaResponse
    {
        $code = (string) $r->query('code', '');
        $req = $code !== '' ? DataDeletionRequest::query()->where('confirmation_code', $code)->first() : null;

        return Inertia::render('workspace/public/data-deletion-status', [
            'code' => $code !== '' ? $code : null,
            'found' => $req !== null,
            'status' => $req?->status->value ?? null,
            'completed' => $req?->status === DataDeletionStatus::Completed,
            'requested_at' => $req?->created_at?->toIso8601String(),
            'completed_at' => $req?->completed_at?->toIso8601String(),
        ]);
    }
}
