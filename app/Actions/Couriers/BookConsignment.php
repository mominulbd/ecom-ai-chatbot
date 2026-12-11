<?php

declare(strict_types=1);

namespace App\Actions\Couriers;

use App\Actions\Commerce\ChangeOrderStatus;
use App\Enums\ActorType;
use App\Enums\Couriers\ConsignmentStatus;
use App\Enums\Couriers\CourierAccountStatus;
use App\Enums\Couriers\CourierCode;
use App\Enums\Couriers\CourierEventSource;
use App\Enums\Couriers\RoutingAction;
use App\Enums\OrderStatus;
use App\Exceptions\DomainException;
use App\Models\CourierAccount;
use App\Models\CourierConsignment;
use App\Models\CourierRate;
use App\Models\CourierRoutingRule;
use App\Models\CourierSetting;
use App\Models\CustomerRiskCheck;
use App\Models\Order;
use App\Models\OrderEvent;
use App\Models\User;
use App\Services\Couriers\CourierManager;
use App\Services\Couriers\Data\ParcelRequest;
use App\Services\Couriers\Exceptions\CourierAuthException;
use App\Services\Couriers\Exceptions\CourierException;
use App\Support\Audit;

/**
 * Book a parcel for an order.
 *
 * - `$courier` given (manual pick) → book with that courier.
 * - `$courier` null → smart routing (ResolveCourierRoute) using the cached BDCourier risk check.
 *   For `via: auto` (auto-book on confirm) a non-"book" decision (team call / advance / hold) returns
 *   null without booking; for a manual request a "hold" decision needs `force`.
 * - When the courier API fails and "send to backup courier" is on, the backup courier is tried once.
 *
 * Options: weight_grams, cod_minor, note, delivery_type, mark_shipped, force, extra (courier ids).
 */
final class BookConsignment
{
    public function __construct(
        private CourierManager $couriers,
        private ResolveCourierRoute $router,
        private SendTrackingLink $tracking,
    ) {}

    /**
     * @param  array<string, mixed>  $options
     */
    public function handle(Order $order, ?CourierCode $courier = null, ?User $actor = null, array $options = [], string $via = 'manual'): ?CourierConsignment
    {
        $active = CourierConsignment::query()->where('order_id', $order->id)
            ->whereNotIn('status', [ConsignmentStatus::Failed->value, ConsignmentStatus::Cancelled->value])->first();
        if ($active) {
            throw DomainException::make('ALREADY_BOOKED', __('couriers.errors.already_booked', ['courier' => $active->courier->label()]), 409);
        }
        if (! in_array($order->status, [OrderStatus::Confirmed, OrderStatus::Packed], true)) {
            throw DomainException::make('ORDER_NOT_BOOKABLE', __('couriers.errors.not_bookable'), 409);
        }

        $settings = CourierSetting::current();
        $options['weight_grams'] ??= $settings->default_weight_grams;
        $options['note'] ??= $settings->delivery_note;
        $backup = null;
        $ruleId = null;

        if ($courier === null) {
            $risk = CustomerRiskCheck::query()->where('phone', $order->customer_phone)->first();
            $route = $this->router->handle($order, $risk, (int) $options['weight_grams']);
            $ruleId = $route['rule_id'];
            if ($route['action'] !== RoutingAction::Book) {
                if ($via === 'auto') {
                    $this->note($order, null, __('couriers.timeline.auto_skipped', ['reason' => __('couriers.routing.actions.'.$route['action']->value)]));

                    return null;
                }
                if ($route['action'] === RoutingAction::Hold && ! ($options['force'] ?? false)) {
                    throw DomainException::make('RISK_HOLD', __('couriers.errors.risk_hold'), 409);
                }
            }
            $courier = $route['courier'];
            $backup = $route['backup'];
            if ($courier === null) {
                throw DomainException::make('COURIER_NOT_CONNECTED', __('couriers.errors.no_courier'), 422);
            }
        }

        $consignment = $this->attempt($order, $courier, $actor, $options, $via);
        if ($consignment->status === ConsignmentStatus::Failed && $backup && $backup !== $courier && $settings->fallback_enabled) {
            $consignment = $this->attempt($order, $backup, $actor, $options, $via);
        }
        if ($consignment->status === ConsignmentStatus::Failed) {
            throw DomainException::make('COURIER_BOOKING_FAILED', __('couriers.errors.booking_failed_reason', ['courier' => $consignment->courier->label(), 'error' => $consignment->error]), 422);
        }

        if ($ruleId) {
            CourierRoutingRule::query()->whereKey($ruleId)->increment('matched_count');
        }
        $this->note($order, $actor, __('couriers.timeline.booked', ['courier' => $consignment->courier->label(), 'code' => $consignment->tracking_code ?? $consignment->consignment_id]));
        Audit::record('courier.booked', $consignment, ['order' => $order->number, 'courier' => $consignment->courier->value, 'via' => $via]);

        if (($options['mark_shipped'] ?? false) && class_exists(ChangeOrderStatus::class)) {
            rescue(fn () => app(ChangeOrderStatus::class)->handle($order->refresh(), $actor, OrderStatus::Shipped, null, null, $actor ? ActorType::User : ActorType::System), report: false);
        }
        if ($settings->send_tracking_link && ($options['send_tracking'] ?? true)) {
            $this->tracking->handle($consignment);
        }

        return $consignment->load('events');
    }

    /**
     * @param  array<string, mixed>  $options
     */
    private function attempt(Order $order, CourierCode $courier, ?User $actor, array $options, string $via): CourierConsignment
    {
        /** @var CourierAccount|null $account */
        $account = CourierAccount::query()->where('courier', $courier->value)->first();
        if (! $account || ! $account->isUsable()) {
            throw DomainException::make('COURIER_NOT_CONNECTED', __('couriers.errors.not_connected', ['courier' => $courier->label()]), 422);
        }
        $parcel = ParcelRequest::fromOrder($order, $options);

        $consignment = CourierConsignment::query()->create([
            'order_id' => $order->id,
            'courier_account_id' => $account->id,
            'courier' => $courier,
            'invoice' => $parcel->invoice,
            'status' => ConsignmentStatus::Pending,
            'cod_amount_minor' => $parcel->codMinor,
            'weight_grams' => $parcel->weightGrams,
            'delivery_type' => $parcel->deliveryType,
            'note' => $parcel->note,
            'booked_by' => $actor?->id,
            'booked_via' => $via,
        ]);

        try {
            $result = $this->couriers->for($courier)->createConsignment($account, $parcel);
        } catch (CourierException $e) {
            if ($e instanceof CourierAuthException) {
                $account->forceFill(['status' => CourierAccountStatus::NeedsReauth, 'last_test_ok' => false, 'last_tested_at' => now(), 'last_test_error' => ($e->httpStatus ?? 401).' '.__('couriers.test.token_expired')])->save();
            }
            $consignment->forceFill(['status' => ConsignmentStatus::Failed, 'error' => mb_substr($e->getMessage(), 0, 250)])->save();

            return $consignment;
        }

        $consignment->forceFill([
            'consignment_id' => $result->consignmentId,
            'tracking_code' => $result->trackingCode,
            'status' => $result->status,
            'raw_status' => $result->rawStatus,
            'delivery_charge_minor' => $result->deliveryChargeMinor ?? $this->rateFor($courier, $parcel),
            'tracking_url' => $courier->trackingUrl($result->trackingCode ?? $result->consignmentId),
            'booked_at' => now(),
            'meta' => ['response' => $result->raw],
        ])->save();
        $consignment->events()->create([
            'workspace_id' => $consignment->workspace_id,
            'status' => $result->status,
            'raw_status' => $result->rawStatus,
            'source' => CourierEventSource::Booking,
            'dedupe_key' => 'booking',
            'occurred_at' => now(),
        ]);

        return $consignment;
    }

    private function rateFor(CourierCode $courier, ParcelRequest $parcel): ?int
    {
        return CourierRate::query()->where('courier', $courier->value)->where('zone', $parcel->zone()->value)->value('charge_minor');
    }

    private function note(Order $order, ?User $actor, string $note): void
    {
        OrderEvent::query()->create([
            'order_id' => $order->id,
            'from_status' => $order->status,
            'to_status' => $order->status,
            'actor_type' => $actor ? ActorType::User : ActorType::System,
            'actor_user_id' => $actor?->id,
            'note' => $note,
        ]);
    }
}
