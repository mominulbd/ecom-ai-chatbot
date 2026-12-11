<?php

declare(strict_types=1);

namespace App\Actions\Couriers;

use App\Enums\Couriers\CourierCode;
use App\Enums\Couriers\CourierEventSource;
use App\Models\CourierAccount;
use App\Models\CourierConsignment;
use App\Models\Order;
use App\Services\Couriers\CarryBee\CarryBeeGateway;
use App\Services\Couriers\CourierManager;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Http\Request;

/**
 * Inbound courier webhook (POST /webhooks/couriers/{courier}).
 *
 * The account is identified by its per-account secret, sent as `?token=` in the callback URL, as a
 * Bearer token (Steadfast), or as X-PATHAO-Signature (Pathao). CarryBee additionally signs the body
 * (X-BEE-Signature HMAC). Couriers retry and duplicate deliveries, so updates are idempotent.
 *
 * @return 'ok'|'ignored'|'unauthorized'|'unknown_consignment'
 */
final class HandleCourierWebhook
{
    public function __construct(private CourierManager $couriers, private ApplyConsignmentUpdate $apply) {}

    public function handle(CourierCode $courier, Request $request): string
    {
        $token = (string) ($request->query->getString('token') ?: $request->bearerToken() ?: $request->header('X-PATHAO-Signature') ?: '');
        if ($token === '') {
            return 'unauthorized';
        }
        /** @var CourierAccount|null $account */
        $account = CurrentWorkspace::bypass(fn () => CourierAccount::query()
            ->where('courier', $courier->value)->where('webhook_token_hash', hash('sha256', $token))->first());
        if (! $account) {
            return 'unauthorized';
        }
        if ($courier === CourierCode::CarryBee && $request->hasHeader('X-BEE-Signature')
            && ! CarryBeeGateway::verifySignature($request, (string) $account->credential('webhook_secret', $token))) {
            return 'unauthorized';
        }

        return CurrentWorkspace::runAs($account->workspace_id, function () use ($courier, $request, $account): string {
            $update = $this->couriers->for($courier)->parseWebhook($request);
            if ($update === null) {
                return 'ignored';
            }
            $q = CourierConsignment::query()->where('courier', $courier->value);
            /** @var CourierConsignment|null $consignment */
            $consignment = $update->consignmentId ? (clone $q)->where('consignment_id', $update->consignmentId)->first() : null;
            if (! $consignment && $update->invoice) {
                $orderId = Order::query()->where('number', (int) preg_replace('/\D+/', '', $update->invoice))->value('id');
                $consignment = $orderId ? (clone $q)->where('order_id', $orderId)->latest()->first() : null;
            }
            if (! $consignment) {
                return 'unknown_consignment';
            }
            $consignment->setRelation('account', $account);
            $this->apply->handle(
                $consignment,
                $update->status,
                $update->rawStatus,
                CourierEventSource::Webhook,
                $update->message,
                $update->occurredAt,
                $update->eventId ?? sha1(json_encode([$update->rawStatus, $update->message, $update->occurredAt?->format(DATE_ATOM)]) ?: ''),
                $update->deliveryChargeMinor,
            );

            return 'ok';
        });
    }
}
