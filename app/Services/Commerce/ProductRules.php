<?php

declare(strict_types=1);

namespace App\Services\Commerce;

use App\Models\CommerceSetting;
use App\Models\Product;

/**
 * Pure catalog rules: variant titles/validation, stock state and AI readiness.
 */
final class ProductRules
{
    public const string DEFAULT_TITLE = 'Default';

    /**
     * "মেরুন / ৬ হাত" in option-name order, or "Default".
     *
     * @param  list<string>  $optionNames
     * @param  array<string, string>  $options
     */
    public static function variantTitle(array $optionNames, array $options): string
    {
        $parts = array_values(array_filter(array_map(fn ($n) => trim((string) ($options[$n] ?? '')), $optionNames), fn ($v) => $v !== ''));

        return $parts === [] ? self::DEFAULT_TITLE : implode(' / ', $parts);
    }

    /**
     * Validate the full variant set. Returns Laravel-style field errors.
     *
     * @param  list<string>  $optionNames
     * @param  list<array<string, mixed>>  $variants
     * @return array<string, list<string>>
     */
    public static function validateVariants(array $optionNames, array $variants): array
    {
        $errors = [];
        $push = function (string $path, string $msg) use (&$errors): void {
            $errors[$path][] = $msg;
        };
        $lower = array_map(fn ($n) => mb_strtolower(trim($n)), $optionNames);
        if (count(array_unique($lower)) !== count($lower)) {
            $push('option_names', __('commerce.errors.duplicate_option_name'));
        }
        if ($optionNames === [] && count($variants) > 1) {
            $push('variants', __('commerce.errors.options_required'));
        }
        $combos = [];
        $skus = [];
        foreach ($variants as $i => $v) {
            $options = (array) ($v['options'] ?? []);
            foreach (array_keys($options) as $k) {
                if (! in_array($k, $optionNames, true)) {
                    $push("variants.$i.options", __('commerce.errors.unknown_option'));
                }
            }
            foreach ($optionNames as $n) {
                if (trim((string) ($options[$n] ?? '')) === '') {
                    $push("variants.$i.options", __('commerce.errors.option_value_required', ['option' => $n]));
                }
            }
            if ($optionNames !== []) {
                $key = implode('|', array_map(fn ($n) => mb_strtolower(trim((string) ($options[$n] ?? ''))), $optionNames));
                if (isset($combos[$key])) {
                    $push("variants.$i.options", __('commerce.errors.duplicate_combination'));
                }
                $combos[$key] = true;
            }
            $sku = trim((string) ($v['sku'] ?? ''));
            if ($sku !== '') {
                if (isset($skus[$sku])) {
                    $push("variants.$i.sku", __('commerce.errors.duplicate_sku'));
                }
                $skus[$sku] = true;
            }
        }

        return $errors;
    }

    /**
     * Stock state over loaded variants.
     *
     * @return array{on_hand: int, reserved: int, available: int, state: string, low_variants: int, out_variants: int}
     */
    public static function stockState(Product $product, ?int $threshold = null): array
    {
        $threshold ??= $product->low_stock_threshold ?? CommerceSetting::current()->low_stock_threshold;
        $variants = $product->variants->where('is_active', true);
        $tracked = $variants->where('track_stock', true);
        $onHand = (int) $tracked->sum(fn ($v) => max(0, $v->stock_qty));
        $reserved = (int) $tracked->sum('reserved_qty');
        $available = (int) $tracked->sum(fn ($v) => $v->available());
        $untracked = $tracked->count() < $variants->count();
        $out = $tracked->filter(fn ($v) => $v->available() <= 0)->count();
        $low = $tracked->filter(fn ($v) => $v->available() > 0 && $v->available() <= $threshold)->count();
        $state = match (true) {
            $variants->isEmpty() => 'out',
            ! $untracked && $available <= 0 => 'out',
            $low > 0 || ($out > 0 && $available <= $threshold) => 'low',
            default => 'in',
        };

        return ['on_hand' => $onHand, 'reserved' => $reserved, 'available' => $available, 'state' => $state, 'low_variants' => $low, 'out_variants' => $out];
    }

    /**
     * AI readiness checklist (Figma product editor right rail).
     *
     * @return array{score: int, ready: bool, checks: list<array{key: string, ok: bool}>}
     */
    public static function aiReadiness(Product $product): array
    {
        $variants = $product->relationLoaded('variants') ? $product->variants : $product->variants()->get();
        $images = $product->relationLoaded('images') ? $product->images : $product->images()->get();
        $facts = collect($product->ai_facts ?? [])->filter(fn ($f) => trim((string) ($f['value'] ?? '')) !== '');
        $factText = mb_strtolower($facts->map(fn ($f) => ($f['label'] ?? '').' '.($f['value'] ?? ''))->implode(' '));
        $optionCount = count($product->option_names);
        $checks = [
            ['key' => 'basics', 'ok' => $product->name !== '' && $variants->isNotEmpty() && $variants->every(fn ($v) => $v->price_minor > 0)],
            ['key' => 'description', 'ok' => mb_strlen((string) $product->description) >= 100],
            ['key' => 'images', 'ok' => $images->count() >= max(2, $optionCount > 0 ? min(4, $variants->count()) : 1)],
            ['key' => 'variants', 'ok' => $variants->isNotEmpty() && $variants->every(fn ($v) => filled($v->sku))],
            ['key' => 'return_policy', 'ok' => str_contains($factText, 'রিটার্ন') || str_contains($factText, 'return')],
            ['key' => 'material', 'ok' => $facts->count() >= 2],
        ];
        $ok = count(array_filter($checks, fn ($c) => $c['ok']));

        return ['score' => (int) round($ok / count($checks) * 100), 'ready' => $ok >= 5, 'checks' => $checks];
    }
}
