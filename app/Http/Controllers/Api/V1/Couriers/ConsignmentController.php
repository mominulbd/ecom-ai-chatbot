<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Couriers;

use App\Actions\Couriers\BookConsignment;
use App\Actions\Couriers\CancelConsignment;
use App\Actions\Couriers\OrderCourierPanel;
use App\Actions\Couriers\SyncConsignmentStatus;
use App\Exceptions\DomainException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Couriers\BookConsignmentRequest;
use App\Http\Requests\Couriers\ConsignmentActionRequest;
use App\Http\Resources\Couriers\ConsignmentResource;
use App\Models\CourierConsignment;
use App\Models\Order;
use App\Services\Couriers\Exceptions\CourierException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Gate;

/**
 * Parcels: book an order with a courier, track and cancel.
 *
 * @tags Couriers
 */
class ConsignmentController extends Controller
{
    /**
     * List consignments.
     *
     * Filters: `order_id`, `courier`, `status`. Newest first, cursor-paginated.
     */
    public function index(Request $request): AnonymousResourceCollection
    {
        Gate::authorize('access-workspace');
        $q = CourierConsignment::query()->with('events')->latest('created_at')->latest('id');
        foreach (['order_id', 'courier', 'status'] as $f) {
            if ($v = $request->query($f)) {
                $q->where($f, $v);
            }
        }

        return ConsignmentResource::collection($q->cursorPaginate(min((int) $request->query('per_page', 30), 100)));
    }

    /**
     * Courier panel for an order.
     *
     * Courier options for the order's zone (charge, this customer's record, suggested/cheapest), the smart-routing
     * suggestion, booking defaults, consignments with their timelines and the cached risk check.
     *
     * @return array{data: array<string, mixed>}
     */
    public function panel(Order $order, OrderCourierPanel $panel): array
    {
        Gate::authorize('access-workspace');

        return ['data' => $panel->handle($order)];
    }

    /**
     * Book a parcel.
     *
     * Omit `courier` to use smart routing. 409 ALREADY_BOOKED / ORDER_NOT_BOOKABLE (order must be confirmed or
     * packed) / RISK_HOLD (risky customer: resend with `force: true`); 422 COURIER_NOT_CONNECTED /
     * COURIER_BOOKING_FAILED (the backup courier is tried first when enabled).
     */
    public function store(BookConsignmentRequest $request, Order $order, BookConsignment $book): JsonResponse
    {
        $consignment = $book->handle($order, $request->courier(), $request->user(), $request->safe()->except('courier'));

        return ConsignmentResource::make($consignment)->response()->setStatusCode(201);
    }

    /** Show a consignment with its status timeline. */
    public function show(CourierConsignment $consignment): ConsignmentResource
    {
        Gate::authorize('access-workspace');

        return ConsignmentResource::make($consignment->load(['events', 'bookedBy']));
    }

    /**
     * Track (refresh status from the courier).
     *
     * 502 COURIER_UNAVAILABLE when the courier API fails.
     */
    public function sync(ConsignmentActionRequest $request, CourierConsignment $consignment, SyncConsignmentStatus $sync): ConsignmentResource
    {
        try {
            $consignment = $sync->handle($consignment, throw: true);
        } catch (CourierException $e) {
            throw DomainException::make('COURIER_UNAVAILABLE', $e->getMessage(), 502);
        }

        return ConsignmentResource::make($consignment->load(['events', 'bookedBy']));
    }

    /**
     * Cancel a parcel (before pickup).
     *
     * 422 COURIER_NOT_SUPPORTED for couriers without a cancel API (Steadfast): cancel in the courier's panel.
     */
    public function cancel(ConsignmentActionRequest $request, CourierConsignment $consignment, CancelConsignment $cancel): ConsignmentResource
    {
        return ConsignmentResource::make($cancel->handle($consignment, $request->user(), $request->validated('reason'))->load(['events', 'bookedBy']));
    }
}
