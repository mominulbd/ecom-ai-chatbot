<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Couriers;

use App\Actions\Couriers\HandleCourierWebhook;
use App\Enums\Couriers\CourierCode;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Courier status webhooks. Pathao and CarryBee require a 202 with their integration header (also on
 * their "webhook_integration" handshake). Unknown parcels answer 202 too so couriers stop retrying.
 */
class CourierWebhookController extends Controller
{
    public function __invoke(Request $request, string $courier, HandleCourierWebhook $handle): JsonResponse
    {
        $code = CourierCode::tryFrom($courier);
        if (! $code || ! $code->hasAdapter() || ! $code->isDelivery()) {
            return response()->json(['message' => 'Not found'], 404);
        }
        $headers = match ($code) {
            CourierCode::Pathao => ['X-Pathao-Merchant-Webhook-Integration-Secret' => (string) config('couriers.pathao.webhook_integration_secret')],
            CourierCode::CarryBee => ['X-CB-Webhook-Integration-Header' => (string) config('couriers.carrybee.webhook_integration_header', '40489fe0-9386-4fc9-8e92-2b2fcb9d451c')],
            default => [],
        };
        $handshake = in_array($request->input('event'), ['webhook_integration', 'webhook.integration'], true);
        $result = $handle->handle($code, $request);

        if ($result === 'unauthorized') {
            // The integration handshake must still succeed so the courier saves the URL.
            return $handshake
                ? response()->json(['status' => 'ok'], 202, $headers)
                : response()->json(['message' => 'Unauthorized'], 401);
        }

        return response()->json(['status' => $result], 202, $headers);
    }
}
