<?php

declare(strict_types=1);

namespace App\Http\Requests\Commerce;

use App\Models\CommerceSetting;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** Stock rules, free delivery, invoice size and order settings (owner, admin). */
class CommerceSettingsRequest extends FormRequest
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
        $rules = [
            'low_stock_threshold' => ['sometimes', 'integer', 'min:0', 'max:10000'],
            'stock_rules' => ['sometimes', 'array'],
            'free_delivery_threshold_minor' => ['nullable', 'integer', 'min:0'],
            'free_delivery_inside_dhaka_only' => ['sometimes', 'boolean'],
            'advance_for_high_risk' => ['sometimes', 'boolean'],
            'order_prefix' => ['sometimes', 'nullable', 'string', 'max:12', 'regex:/^[A-Za-z0-9\-]*$/'],
            'invoice_size' => ['sometimes', Rule::in(['a4', 'a5'])],
            'return_window_days' => ['sometimes', 'integer', 'min:0', 'max:90'],
            'auto_cancel_hours' => ['nullable', 'integer', 'min:1', 'max:720'],
        ];
        foreach (array_keys(CommerceSetting::DEFAULT_STOCK_RULES) as $key) {
            $rules["stock_rules.$key"] = ['sometimes', 'boolean'];
        }

        return $rules;
    }
}
