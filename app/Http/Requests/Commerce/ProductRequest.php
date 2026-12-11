<?php

declare(strict_types=1);

namespace App\Http\Requests\Commerce;

use App\Enums\ProductStatus;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Create / update a product (owner, admin). On update every field is optional.
 * Money fields are integers in poisha. `variants` replaces the full variant set when present.
 */
class ProductRequest extends FormRequest
{
    public function authorize(): bool
    {
        return (bool) $this->user()?->can('manage-workspace');
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $req = $this->isMethod('POST') ? 'required' : 'sometimes';

        return [
            'name' => [$req, 'string', 'max:200'],
            'name_en' => ['nullable', 'string', 'max:200'],
            'description' => ['nullable', 'string', 'max:5000'],
            'category_id' => ['nullable', 'uuid'],
            'sku' => ['nullable', 'string', 'max:64'],
            'status' => ['sometimes', Rule::enum(ProductStatus::class)],
            'tags' => ['sometimes', 'array', 'max:30'],
            'tags.*' => ['string', 'max:50'],
            'option_names' => ['sometimes', 'array', 'max:3'],
            'option_names.*' => ['required', 'string', 'max:40'],
            'price_minor' => [Rule::requiredIf($this->isMethod('POST') && ! $this->has('variants')), 'nullable', 'integer', 'min:0', 'max:100000000000'],
            'compare_at_price_minor' => ['nullable', 'integer', 'min:0'],
            'cost_price_minor' => ['nullable', 'integer', 'min:0'],
            'min_price_minor' => ['nullable', 'integer', 'min:0'],
            'stock_qty' => ['nullable', 'integer', 'min:0', 'max:1000000'],
            'ai_negotiation' => ['sometimes', 'boolean'],
            'hide_when_sold_out' => ['sometimes', 'boolean'],
            'low_stock_alert' => ['sometimes', 'boolean'],
            'low_stock_threshold' => ['nullable', 'integer', 'min:0', 'max:10000'],
            'ai_facts' => ['sometimes', 'array', 'max:20'],
            'ai_facts.*.label' => ['required', 'string', 'max:60'],
            'ai_facts.*.value' => ['nullable', 'string', 'max:500'],
            'position' => ['sometimes', 'integer'],
            'variants' => ['sometimes', 'array', 'min:1', 'max:100'],
            'variants.*.id' => ['nullable', 'uuid'],
            'variants.*.sku' => ['nullable', 'string', 'max:64'],
            'variants.*.options' => ['nullable', 'array'],
            'variants.*.options.*' => ['nullable', 'string', 'max:60'],
            'variants.*.price_minor' => ['required', 'integer', 'min:0', 'max:100000000000'],
            'variants.*.compare_at_price_minor' => ['nullable', 'integer', 'min:0'],
            'variants.*.stock_qty' => ['nullable', 'integer', 'min:0', 'max:1000000'],
            'variants.*.track_stock' => ['sometimes', 'boolean'],
            'variants.*.is_active' => ['sometimes', 'boolean'],
            'images' => ['sometimes', 'array', 'max:10'],
            'images.*.id' => ['nullable', 'uuid'],
            'images.*.media_asset_id' => ['nullable', 'uuid'],
            'images.*.url' => ['nullable', 'url', 'max:2000'],
            'images.*.alt' => ['nullable', 'string', 'max:200'],
            'images.*.variant_id' => ['nullable', 'uuid'],
            'images.*.variant_sku' => ['nullable', 'string', 'max:64'],
        ];
    }
}
