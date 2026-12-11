<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Commerce;

use App\Actions\Commerce\BulkChangeOrderStatus;
use App\Actions\Commerce\ChangeOrderStatus;
use App\Actions\Commerce\CreateOrder;
use App\Actions\Commerce\ListOrders;
use App\Actions\Commerce\QuoteOrder;
use App\Actions\Commerce\SearchProducts;
use App\Actions\Commerce\UpdateOrder;
use App\Enums\OrderSource;
use App\Enums\OrderStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Commerce\OrderRequest;
use App\Http\Requests\Commerce\OrderStatusRequest;
use App\Http\Requests\Commerce\QuoteOrderRequest;
use App\Http\Resources\Commerce\CommerceSettingResource;
use App\Http\Resources\Commerce\DeliveryZoneResource;
use App\Http\Resources\Commerce\OrderResource;
use App\Http\Resources\Commerce\ProductVariantResource;
use App\Models\CommerceSetting;
use App\Models\Contact;
use App\Models\Conversation;
use App\Models\DeliveryZone;
use App\Models\Order;
use App\Models\ProductVariant;
use App\Services\Commerce\BdGeo;
use App\Support\BanglaDigits;
use App\Support\Phone;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class OrderController extends Controller
{
    public function index(Request $request, ListOrders $list): Response
    {
        $filters = $request->only(['q', 'status', 'channel', 'delivery_zone_id', 'from', 'to']);
        $page = $list->query($filters)->paginate(min((int) $request->query('per_page', 10), 100))->withQueryString();

        return Inertia::render('commerce/orders/index', [
            'orders' => OrderResource::collection($page),
            'filters' => $filters,
            'counts' => $list->counts(),
            'stats' => $list->stats(),
            'zones' => DeliveryZoneResource::collection(DeliveryZone::query()->orderBy('position')->get()),
        ]);
    }

    /** New order form. `?conversation=&contact=` prefill the customer and link the order to the chat. */
    public function create(Request $request): Response
    {
        $conversation = $request->query('conversation') ? Conversation::query()->whereKey($request->query('conversation'))->first() : null;
        $contactId = $request->query('contact') ?? $conversation?->contact_id;
        $contact = $contactId ? Contact::query()->withCount('orders')->whereKey($contactId)->first() : null;

        return Inertia::render('commerce/orders/form', [
            'order' => null,
            'prefill' => [
                'conversation_id' => $conversation?->id,
                'channel' => $conversation?->channel_type->value,
                'contact' => $contact ? $this->contactPayload($contact) : null,
            ],
            ...$this->formProps(),
        ]);
    }

    public function store(OrderRequest $request, CreateOrder $create): RedirectResponse
    {
        $data = $request->validated();
        $source = ! empty($data['conversation_id']) ? OrderSource::Chat : OrderSource::Manual;
        $order = $create->handle(CurrentWorkspace::get(), $request->user(), $data, $source);

        return to_route('commerce.orders.show', $order)->with('toast', __('commerce.toast.order_created', ['number' => $order->number]));
    }

    public function show(Order $order): Response
    {
        $order->load(['items', 'events.actor', 'deliveryZone', 'contact', 'conversation', 'createdBy']);
        $contact = $order->contact_id ? Contact::query()->find($order->contact_id) : null;

        return Inertia::render('commerce/orders/show', [
            'order' => OrderResource::make($order),
            'customer' => $contact ? $this->contactPayload($contact) : null,
            'settings' => CommerceSettingResource::make(CommerceSetting::current()),
        ]);
    }

    public function edit(Order $order): Response
    {
        $order->load(['items', 'deliveryZone', 'contact']);
        $contact = $order->contact_id ? Contact::query()->find($order->contact_id) : null;

        return Inertia::render('commerce/orders/form', [
            'order' => OrderResource::make($order),
            'prefill' => ['conversation_id' => $order->conversation_id, 'channel' => null, 'contact' => $contact ? $this->contactPayload($contact) : null],
            ...$this->formProps(),
        ]);
    }

    public function update(OrderRequest $request, Order $order, UpdateOrder $update): RedirectResponse
    {
        $update->handle($order, $request->user(), $request->validated());

        return to_route('commerce.orders.show', $order)->with('toast', __('commerce.toast.order_updated'));
    }

    public function status(OrderStatusRequest $request, Order $order, ChangeOrderStatus $change): RedirectResponse
    {
        $d = $request->validated();
        $o = $change->handle($order, $request->user(), OrderStatus::from($d['status']), $d['note'] ?? null, $d['confirmation_method'] ?? null);

        return back()->with('toast', __('commerce.toast.status_changed', ['number' => $o->number, 'status' => __('commerce.status.'.$o->status->value)]));
    }

    public function bulkStatus(OrderStatusRequest $request, BulkChangeOrderStatus $bulk): RedirectResponse
    {
        $d = $request->validate(['order_ids' => ['required', 'array', 'min:1']]) + $request->validated();
        $r = $bulk->handle($d['order_ids'], $request->user(), OrderStatus::from($d['status']), $d['note'] ?? null);
        $type = $r['failed'] === [] ? 'success' : 'warning';

        return back()->with('toast', ['type' => $type, 'message' => __('commerce.toast.bulk_status', ['updated' => BanglaDigits::localize($r['updated']), 'failed' => BanglaDigits::localize(count($r['failed']))])]);
    }

    public function quote(QuoteOrderRequest $request, QuoteOrder $quote): JsonResponse
    {
        return response()->json($quote->handle($request->validated()));
    }

    public function invoice(Order $order): Response
    {
        $order->load(['items', 'deliveryZone']);

        return Inertia::render('commerce/orders/invoice', [
            'order' => OrderResource::make($order),
            'settings' => CommerceSettingResource::make(CommerceSetting::current()),
            'seller' => ['name' => CurrentWorkspace::get()->name, 'phone' => CurrentWorkspace::get()->phone, 'logo_url' => CurrentWorkspace::get()->logo_url ?? null],
        ]);
    }

    /** Product picker: variants matching a query (name / SKU), with live price + stock. */
    public function searchVariants(Request $request, SearchProducts $search): JsonResponse
    {
        $q = trim((string) $request->query('q', ''));
        $variants = $q === ''
            ? ProductVariant::query()->with(['product.images'])->whereHas('product', fn ($p) => $p->where('status', 'active'))->where('is_active', true)->latest('updated_at')->limit(8)->get()
            : $search->handle($q, 8, includeSoldOut: true)->flatMap(fn ($p) => $p->variants->each(fn ($v) => $v->setRelation('product', $p)));

        return response()->json(['data' => ProductVariantResource::collection($variants->take(12))->resolve()]);
    }

    /** Customer picker: contacts by phone or name, with order history counts. */
    public function searchCustomers(Request $request): JsonResponse
    {
        $q = trim((string) $request->query('q', ''));
        $digits = preg_replace('/\D/', '', BanglaDigits::toLatin($q));
        $contacts = Contact::query()->withCount('orders')
            ->when($q !== '', fn ($w) => $w->where(fn ($x) => $x->whereRaw('display_name ilike ?', ['%'.addcslashes($q, '\\%_').'%'])
                ->when(strlen((string) $digits) >= 4, fn ($y) => $y->orWhere('phone', 'like', '%'.ltrim(str_starts_with((string) $digits, '880') ? substr((string) $digits, 3) : (string) $digits, '0').'%'))))
            ->orderByDesc('updated_at')->limit(8)->get();

        return response()->json(['data' => $contacts->map(fn ($c) => $this->contactPayload($c))->values()]);
    }

    /**
     * @return array<string, mixed>
     */
    private function contactPayload(Contact $c): array
    {
        $orders = Order::query()->where('contact_id', $c->id)->selectRaw('count(*) as total, count(*) filter (where status = ?) as delivered, count(*) filter (where status = ?) as returned', ['delivered', 'returned'])->first();

        return [
            'id' => $c->id,
            'name' => $c->display_name,
            'phone' => $c->phone,
            'phone_local' => Phone::toLocal($c->phone) ?? $c->phone,
            'address' => $c->address,
            'district' => BdGeo::districtKey($c->district) ?? $c->district,
            'area' => $c->area,
            'avatar_url' => $c->avatar_url,
            'orders_count' => (int) ($orders->total ?? 0),
            'delivered_count' => (int) ($orders->delivered ?? 0),
            'returned_count' => (int) ($orders->returned ?? 0),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function formProps(): array
    {
        return [
            'zones' => DeliveryZoneResource::collection(DeliveryZone::query()->where('is_active', true)->orderBy('position')->get()),
            'geo' => BdGeo::options(),
            'settings' => CommerceSettingResource::make(CommerceSetting::current()),
        ];
    }
}
