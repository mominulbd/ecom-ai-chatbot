<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Commerce;

use App\Actions\Commerce\BulkChangeOrderStatus;
use App\Actions\Commerce\ChangeOrderStatus;
use App\Actions\Commerce\CreateOrder;
use App\Actions\Commerce\ListOrders;
use App\Actions\Commerce\QuoteOrder;
use App\Actions\Commerce\UpdateOrder;
use App\Enums\OrderSource;
use App\Enums\OrderStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Commerce\OrderRequest;
use App\Http\Requests\Commerce\OrderStatusRequest;
use App\Http\Requests\Commerce\QuoteOrderRequest;
use App\Http\Resources\Commerce\CommerceSettingResource;
use App\Http\Resources\Commerce\OrderResource;
use App\Models\CommerceSetting;
use App\Models\Order;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\URL;
use Symfony\Component\HttpFoundation\Response;

/**
 * COD orders: list, create (manual / from chat), edit, status changes, invoice.
 *
 * @tags Commerce · Orders
 */
class OrderController extends Controller
{
    /**
     * List orders.
     *
     * Filters: `q` (order number, customer name or phone; Bangla digits ok), `status`, `source`, `channel`,
     * `delivery_zone_id`, `contact_id`, `conversation_id`, `from` / `to` (Y-m-d, Dhaka time). Cursor-paginated.
     * `meta.counts` has per-status counts.
     */
    public function index(Request $request, ListOrders $list): AnonymousResourceCollection
    {
        $q = $list->query($request->only(['q', 'status', 'source', 'channel', 'delivery_zone_id', 'contact_id', 'conversation_id', 'from', 'to']));

        return OrderResource::collection($q->cursorPaginate(min((int) $request->query('per_page', 30), 100)))
            ->additional(['counts' => $list->counts()]);
    }

    /**
     * Order KPIs (today, awaiting confirmation, COD due, return rate).
     *
     * @return array{data: array{today: int, today_delta_pct: float|null, pending_confirmation: int, pending_over_2h: int, cod_due_minor: int, in_transit: int, ready_to_ship: int, return_rate_pct: float, counts: array<string, int>}}
     */
    public function stats(ListOrders $list): array
    {
        return ['data' => $list->stats() + ['counts' => $list->counts()]];
    }

    /**
     * Create an order.
     *
     * Prices come from the live catalog. `status` confirmed reserves stock (409 INSUFFICIENT_STOCK when short);
     * draft waits for customer confirmation. Pass `conversation_id` to link the order to a chat.
     */
    public function store(OrderRequest $request, CreateOrder $create): JsonResponse
    {
        $data = $request->validated();
        $source = ! empty($data['conversation_id']) ? OrderSource::Chat : OrderSource::Manual;

        return OrderResource::make($create->handle(CurrentWorkspace::get(), $request->user(), $data, $source))->response()->setStatusCode(201);
    }

    /**
     * Quote an order (no writes).
     *
     * Priced lines, resolved delivery zone and charge, totals and stock shortfalls for a draft cart.
     *
     * @return array{data: array<string, mixed>}
     */
    public function quote(QuoteOrderRequest $request, QuoteOrder $quote): array
    {
        return ['data' => $quote->handle($request->validated())];
    }

    /**
     * Show an order with items and timeline.
     */
    public function show(Order $order): OrderResource
    {
        return OrderResource::make($order->load(['items', 'events.actor', 'deliveryZone', 'conversation', 'createdBy']));
    }

    /**
     * Update an order.
     *
     * Items, customer, delivery and discount only while draft or confirmed (409 ORDER_NOT_EDITABLE afterwards); notes any time.
     */
    public function update(OrderRequest $request, Order $order, UpdateOrder $update): OrderResource
    {
        return OrderResource::make($update->handle($order, $request->user(), $request->validated()));
    }

    /**
     * Change order status.
     *
     * Allowed: draft→confirmed|cancelled, confirmed→packed|shipped|cancelled, packed→shipped|cancelled,
     * shipped→delivered|returned, delivered→returned. Cancel needs `note`. 409 INVALID_STATUS_TRANSITION otherwise.
     */
    public function status(OrderStatusRequest $request, Order $order, ChangeOrderStatus $change): OrderResource
    {
        $d = $request->validated();

        return OrderResource::make($change->handle($order, $request->user(), OrderStatus::from($d['status']), $d['note'] ?? null, $d['confirmation_method'] ?? null));
    }

    /**
     * Change many orders' status.
     *
     * @return array{data: array{updated: int, failed: list<array{id: string, number: int, code: string, message: string}>}}
     */
    public function bulkStatus(OrderStatusRequest $request, BulkChangeOrderStatus $bulk): array
    {
        $request->validate(['order_ids' => ['required', 'array', 'min:1']]);
        $d = $request->validated();

        return ['data' => $bulk->handle($d['order_ids'], $request->user(), OrderStatus::from($d['status']), $d['note'] ?? null)];
    }

    /**
     * Invoice data.
     *
     * The order, seller details and invoice settings, plus `html_url` (printable A4/A5 HTML, valid 30 minutes, no auth needed).
     *
     * @return array{data: array<string, mixed>}
     */
    public function invoice(Order $order): array
    {
        $ws = CurrentWorkspace::get();

        return ['data' => [
            'order' => OrderResource::make($order->load(['items', 'deliveryZone']))->resolve(),
            'seller' => ['name' => $ws->name, 'phone' => $ws->phone],
            'settings' => CommerceSettingResource::make(CommerceSetting::current())->resolve(),
            'html_url' => URL::temporarySignedRoute('api.v1.commerce.invoice.html', now()->addMinutes(30), ['workspace' => $ws->id, 'order' => $order->id]),
        ]];
    }

    /**
     * Invoice HTML (signed URL from the invoice endpoint).
     */
    public function html(string $workspace, string $order): Response
    {
        return CurrentWorkspace::runAs($workspace, function () use ($order) {
            $o = Order::query()->with(['items', 'deliveryZone'])->findOrFail($order);

            return response()->view('commerce.invoice', [
                'order' => $o,
                'workspace' => CurrentWorkspace::get(),
                'settings' => CommerceSetting::current(),
            ]);
        });
    }
}
