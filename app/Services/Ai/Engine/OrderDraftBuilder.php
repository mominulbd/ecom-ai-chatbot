<?php

declare(strict_types=1);

namespace App\Services\Ai\Engine;

use App\Enums\ProductStatus;
use App\Models\ProductVariant;
use App\Support\Phone;

/**
 * Builds a COD order draft with prices recomputed from the catalog. Nothing is written here: GenerateAiReply
 * persists the draft through COMMERCE CreateOrder and asks the customer to confirm with a button. Only the Confirm
 * postback (never free text parsed by the LLM) finalises the order.
 */
final class OrderDraftBuilder
{
    /**
     * @param  list<array{variant_id?: string|null, product_id?: string|null, quantity?: int|null}>  $items
     * @param  array{name?: string|null, phone?: string|null, address?: string|null, district?: string|null, area?: string|null}  $customer
     * @param  array<string, mixed>  $guardrails  normalised
     * @return array{ok: true, draft: array<string, mixed>}|array{ok: false, error: string, details?: mixed}
     */
    public static function build(array $items, array $customer, ?string $note, array $guardrails): array
    {
        if ($items === []) {
            return ['ok' => false, 'error' => 'no_items'];
        }

        $merged = [];
        foreach ($items as $it) {
            $vid = $it['variant_id'] ?? null;
            if (! $vid && ! empty($it['product_id'])) {
                $variants = ProductVariant::query()->where('product_id', $it['product_id'])->get(['id', 'title']);
                if ($variants->count() === 1) {
                    $vid = (string) $variants->first()->id;
                } elseif ($variants->count() > 1) {
                    return ['ok' => false, 'error' => 'variant_required', 'details' => [
                        'product_id' => $it['product_id'],
                        'variants' => $variants->map(fn ($v) => ['variant_id' => (string) $v->id, 'title' => $v->title])->all(),
                    ]];
                } else {
                    return ['ok' => false, 'error' => 'product_not_found', 'details' => ['product_id' => $it['product_id']]];
                }
            }
            if (! $vid) {
                continue;
            }
            $merged[$vid] = ($merged[$vid] ?? 0) + max(1, min(999, (int) ($it['quantity'] ?? 1)));
        }

        $variants = ProductVariant::query()
            ->whereIn('id', array_keys($merged))
            ->whereHas('product', fn ($q) => $q->where('status', ProductStatus::Active))
            ->with(['product.variants', 'product.images' => fn ($q) => $q->orderBy('position')])
            ->get()
            ->keyBy('id');

        $missing = array_values(array_diff(array_keys($merged), $variants->keys()->map(fn ($k) => (string) $k)->all()));
        if ($missing !== []) {
            return ['ok' => false, 'error' => 'variant_not_found', 'details' => ['variant_ids' => $missing]];
        }

        $lines = [];
        $stockIssues = [];
        foreach ($merged as $vid => $qty) {
            /** @var ProductVariant $v */
            $v = $variants->get($vid);
            $info = ProductCatalog::variant($v);
            if ($info['stock_qty'] !== null && $info['stock_qty'] < $qty) {
                $stockIssues[] = ['variant_id' => $vid, 'requested' => $qty, 'available' => max(0, $info['stock_qty'])];
            }
            $product = $v->product;
            $lines[] = [
                'product_id' => (string) $product->id,
                'variant_id' => (string) $vid,
                'product_name' => (string) $product->name,
                'variant_title' => $product->variants->count() > 1 || $v->title !== 'Default' ? $v->title : null,
                'sku' => $v->sku,
                'image_url' => $product->images->first()?->url,
                'unit_price_minor' => $info['price_minor'],
                'quantity' => $qty,
                'line_total_minor' => $info['price_minor'] * $qty,
            ];
        }

        $phone = filled($customer['phone'] ?? null) ? Phone::normalizeBd((string) $customer['phone']) : null;
        $districtText = (string) ($customer['district'] ?? $customer['area'] ?? $customer['address'] ?? '');
        $district = $districtText !== '' ? BdDistricts::resolve($districtText) : null;
        $quote = DeliveryQuoter::quote($district)['quote'];

        $subtotal = array_sum(array_column($lines, 'line_total_minor'));
        $delivery = (int) ($quote['delivery_charge_minor'] ?? 0);
        $total = $subtotal + $delivery;

        $name = trim((string) ($customer['name'] ?? '')) ?: null;
        $address = trim((string) ($customer['address'] ?? '')) ?: null;
        $missingFields = [];
        if (! $name) {
            $missingFields[] = 'name';
        }
        if (! $phone) {
            $missingFields[] = 'phone';
        }
        if (! $address || mb_strlen($address) < 3) {
            $missingFields[] = 'address';
        }
        if (! $district) {
            $missingFields[] = 'district';
        }

        $limit = $guardrails['human_approval_above_minor'] ?? null;

        return ['ok' => true, 'draft' => [
            'items' => $lines,
            'customer' => [
                'name' => $name,
                'phone' => $phone,
                'address' => $address,
                'district' => $district['code'] ?? null,
                'area' => trim((string) ($customer['area'] ?? '')) ?: null,
            ],
            'delivery_zone' => $quote['zone'] ?? null,
            'subtotal_minor' => $subtotal,
            'delivery_charge_minor' => $delivery,
            'discount_minor' => 0,
            'total_minor' => $total,
            'payment_method' => 'cod',
            'note' => trim((string) $note) ?: null,
            'missing_fields' => $missingFields,
            'stock_issues' => $stockIssues,
            'requires_human_approval' => $limit !== null && $total > $limit,
            'ready_for_confirmation' => $missingFields === [] && $stockIssues === [] && $lines !== [],
        ]];
    }
}
