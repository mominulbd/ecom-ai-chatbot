<?php

declare(strict_types=1);

namespace App\Actions\Commerce;

use App\Enums\ActorType;
use App\Enums\OrderSource;
use App\Enums\OrderStatus;
use App\Enums\PaymentMethod;
use App\Enums\PaymentStatus;
use App\Events\Commerce\OrderCreated;
use App\Exceptions\DomainException;
use App\Models\Contact;
use App\Models\Conversation;
use App\Models\Order;
use App\Models\OrderEvent;
use App\Models\User;
use App\Models\Workspace;
use App\Services\Commerce\BdGeo;
use App\Services\Commerce\OrderPricer;
use App\Services\Commerce\StockLedger;
use App\Support\Audit;
use App\Support\Phone;
use Illuminate\Support\Facades\DB;

/**
 * Create a COD order (manual form, inbox "create order from chat", AI draft).
 *
 * $data: customer_name, customer_phone, shipping_address, district?, area?, items[{variant_id, quantity, unit_price_minor?}],
 *        status? (draft|confirmed), contact_id?, conversation_id?, delivery_zone_id?, delivery_charge_minor?,
 *        discount_minor?, note?, internal_note?, create_contact? (bool).
 * AI orders (source ai) always start as draft (= pending customer confirmation) and send nothing themselves.
 * Confirmed orders reserve stock immediately.
 */
final class CreateOrder
{
    public function __construct(private OrderPricer $pricer) {}

    /**
     * @param  array<string, mixed>  $data
     */
    public function handle(Workspace $workspace, ?User $actor, array $data, OrderSource $source): Order
    {
        $status = $source === OrderSource::Ai
            ? OrderStatus::Draft
            : OrderStatus::tryFrom((string) ($data['status'] ?? 'draft')) ?? OrderStatus::Draft;
        if (! in_array($status, [OrderStatus::Draft, OrderStatus::Confirmed], true)) {
            throw DomainException::make('VALIDATION_FAILED', __('commerce.errors.invalid_initial_status'), 422, ['status' => [__('commerce.errors.invalid_initial_status')]]);
        }
        $actorType = $source === OrderSource::Ai ? ActorType::Ai : ($actor ? ActorType::User : ActorType::System);

        $order = DB::transaction(function () use ($workspace, $actor, $data, $source, $status, $actorType) {
            $conversation = isset($data['conversation_id']) ? Conversation::query()->whereKey($data['conversation_id'])->first() : null;
            if (isset($data['conversation_id']) && $conversation === null) {
                throw DomainException::make('VALIDATION_FAILED', __('commerce.errors.conversation_not_found'), 422, ['conversation_id' => [__('commerce.errors.conversation_not_found')]]);
            }
            $phone = Phone::normalizeBd((string) ($data['customer_phone'] ?? '')) ?? (string) ($data['customer_phone'] ?? '');
            $contact = $this->contact($data, $conversation, $phone);

            $lines = $this->pricer->priceItems($data['items'] ?? [], allowPriceOverride: $actorType === ActorType::User);
            $district = BdGeo::districtKey($data['district'] ?? null) ?? ($data['district'] ?? null);
            $area = $data['area'] ?? null;
            $totals = $this->pricer->totals($lines, $district, $area, $data['delivery_zone_id'] ?? null,
                isset($data['delivery_charge_minor']) ? (int) $data['delivery_charge_minor'] : null, (int) ($data['discount_minor'] ?? 0));

            $order = Order::query()->create([
                'number' => $workspace->nextSequence('order'),
                'status' => $status,
                'source' => $source,
                'payment_method' => PaymentMethod::Cod,
                'payment_status' => PaymentStatus::Unpaid,
                'contact_id' => $contact?->id,
                'conversation_id' => $conversation?->id,
                'customer_name' => trim((string) ($data['customer_name'] ?? $contact->display_name ?? '')),
                'customer_phone' => $phone,
                'shipping_address' => trim((string) ($data['shipping_address'] ?? $contact->address ?? '')),
                'district' => $district,
                'area' => $area,
                'delivery_zone_id' => $totals['zone']?->id,
                'subtotal_minor' => $totals['subtotal_minor'],
                'delivery_charge_minor' => $totals['delivery_charge_minor'],
                'discount_minor' => $totals['discount_minor'],
                'total_minor' => $totals['total_minor'],
                'note' => $data['note'] ?? null,
                'internal_note' => $data['internal_note'] ?? null,
                'created_by_type' => $actorType,
                'created_by_user_id' => $actor?->id,
                'confirmed_at' => $status === OrderStatus::Confirmed ? now() : null,
                'confirmation_method' => $status === OrderStatus::Confirmed ? 'manual' : null,
            ]);
            foreach ($lines as $line) {
                $order->items()->create($line);
            }
            OrderEvent::query()->create([
                'order_id' => $order->id, 'from_status' => null, 'to_status' => $status,
                'actor_type' => $actorType, 'actor_user_id' => $actor?->id,
                'note' => $source === OrderSource::Ai ? 'ai_draft' : null,
            ]);
            if ($status === OrderStatus::Confirmed) {
                StockLedger::as($actor, $actorType)->reserve($order, OrderPricer::quantities($lines));
            }
            Audit::record('order.created', $order, ['number' => $order->number, 'status' => $status->value, 'source' => $source->value, 'total_minor' => $order->total_minor], actor: $actorType === ActorType::Ai ? ActorType::Ai : null);

            return $order;
        });

        $order->load(['items', 'events.actor', 'deliveryZone', 'contact', 'conversation']);
        rescue(fn () => event(new OrderCreated($order)), report: false);

        return $order;
    }

    /**
     * @param  array<string, mixed>  $data
     */
    private function contact(array $data, ?Conversation $conversation, string $phone): ?Contact
    {
        if (! empty($data['contact_id'])) {
            return Contact::query()->whereKey($data['contact_id'])->first()
                ?? throw DomainException::make('VALIDATION_FAILED', __('commerce.errors.contact_not_found'), 422, ['contact_id' => [__('commerce.errors.contact_not_found')]]);
        }
        if ($conversation?->contact_id) {
            return Contact::query()->find($conversation->contact_id);
        }
        if ($phone !== '' && ($existing = Contact::query()->where('phone', $phone)->first())) {
            return $existing;
        }
        if (! empty($data['create_contact']) && $phone !== '') {
            return Contact::query()->create([
                'display_name' => trim((string) $data['customer_name']),
                'phone' => $phone,
                'address' => $data['shipping_address'] ?? null,
                'district' => $data['district'] ?? null,
                'area' => $data['area'] ?? null,
            ]);
        }

        return null;
    }
}
