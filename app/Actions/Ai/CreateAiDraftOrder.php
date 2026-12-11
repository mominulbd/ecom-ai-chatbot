<?php

declare(strict_types=1);

namespace App\Actions\Ai;

use App\Enums\ActorType;
use App\Enums\OrderSource;
use App\Enums\OrderStatus;
use App\Enums\PaymentMethod;
use App\Models\Conversation;
use App\Models\Order;
use App\Models\OrderItem;
use App\Support\Tenancy\CurrentWorkspace;

/**
 * Persists an AI order draft (from the draft_order tool) as an order in `draft` status with source `ai`, through
 * COMMERCE's App\Actions\Commerce\CreateOrder. The customer confirms it with the order-confirm button.
 */
final class CreateAiDraftOrder
{
    private const COMMERCE_ACTION = 'App\\Actions\\Commerce\\CreateOrder';

    /**
     * @param  array<string, mixed>  $draft
     */
    public function handle(Conversation $c, array $draft): Order
    {
        $data = [
            'status' => OrderStatus::Draft->value,
            'payment_method' => PaymentMethod::Cod->value,
            'contact_id' => $c->contact_id,
            'conversation_id' => $c->id,
            'customer_name' => (string) ($draft['customer']['name'] ?? ''),
            'customer_phone' => (string) ($draft['customer']['phone'] ?? ''),
            'shipping_address' => (string) ($draft['customer']['address'] ?? ''),
            'district' => $draft['customer']['district'] ?? null,
            'area' => $draft['customer']['area'] ?? null,
            'delivery_zone_id' => $draft['delivery_zone']['id'] ?? null,
            'delivery_charge_minor' => (int) ($draft['delivery_charge_minor'] ?? 0),
            'discount_minor' => 0,
            'note' => $draft['note'] ?? null,
            'items' => array_map(fn (array $i): array => [
                'product_id' => $i['product_id'],
                'variant_id' => $i['variant_id'],
                'quantity' => (int) $i['quantity'],
                'unit_price_minor' => (int) $i['unit_price_minor'],
            ], (array) ($draft['items'] ?? [])),
        ];

        if (class_exists(self::COMMERCE_ACTION)) {
            return app(self::COMMERCE_ACTION)->handle(CurrentWorkspace::get(), null, $data, OrderSource::Ai);
        }

        // Fallback until COMMERCE ships CreateOrder: write the draft directly (prices already recomputed server-side).
        $order = Order::query()->create([
            'number' => CurrentWorkspace::get()->nextSequence('order'),
            'status' => OrderStatus::Draft,
            'source' => OrderSource::Ai,
            'payment_method' => PaymentMethod::Cod,
            'contact_id' => $c->contact_id,
            'conversation_id' => $c->id,
            'customer_name' => $data['customer_name'],
            'customer_phone' => $data['customer_phone'],
            'shipping_address' => $data['shipping_address'],
            'district' => $data['district'],
            'area' => $data['area'],
            'delivery_zone_id' => $data['delivery_zone_id'],
            'subtotal_minor' => (int) $draft['subtotal_minor'],
            'delivery_charge_minor' => (int) $draft['delivery_charge_minor'],
            'discount_minor' => 0,
            'total_minor' => (int) $draft['total_minor'],
            'note' => $data['note'],
            'created_by_type' => ActorType::Ai,
        ]);
        foreach ((array) $draft['items'] as $i) {
            OrderItem::query()->create([
                'order_id' => $order->id,
                'product_id' => $i['product_id'],
                'variant_id' => $i['variant_id'],
                'product_name' => $i['product_name'],
                'variant_title' => $i['variant_title'],
                'sku' => $i['sku'],
                'image_url' => $i['image_url'],
                'unit_price_minor' => $i['unit_price_minor'],
                'quantity' => $i['quantity'],
                'line_total_minor' => $i['line_total_minor'],
            ]);
        }

        return $order;
    }
}
