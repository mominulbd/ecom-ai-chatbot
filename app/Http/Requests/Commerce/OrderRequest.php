<?php

declare(strict_types=1);

namespace App\Http\Requests\Commerce;

use App\Support\Phone;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Create (POST) or edit (PATCH/PUT) an order. Any workspace member. Money in poisha.
 * `status` on create: draft (save as draft / awaiting confirmation) or confirmed (reserves stock).
 */
class OrderRequest extends FormRequest
{
    public function authorize(): bool
    {
        return (bool) $this->user()?->can('access-workspace');
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $req = $this->isMethod('POST') ? 'required' : 'sometimes';

        return [
            'status' => ['sometimes', Rule::in(['draft', 'confirmed'])],
            'contact_id' => ['nullable', 'uuid'],
            'conversation_id' => ['nullable', 'uuid'],
            'create_contact' => ['sometimes', 'boolean'],
            'customer_name' => [$req, 'string', 'max:120'],
            'customer_phone' => [$req, 'string', 'max:20', function (string $attr, mixed $value, \Closure $fail): void {
                if (! Phone::isValidBd((string) $value)) {
                    $fail(__('commerce.errors.invalid_phone'));
                }
            }],
            'shipping_address' => [$req, 'string', 'max:500'],
            'district' => ['nullable', 'string', 'max:60'],
            'area' => ['nullable', 'string', 'max:60'],
            'delivery_zone_id' => ['nullable', 'uuid'],
            'delivery_charge_minor' => ['nullable', 'integer', 'min:0', 'max:10000000'],
            'discount_minor' => ['nullable', 'integer', 'min:0'],
            'note' => ['nullable', 'string', 'max:1000'],
            'internal_note' => ['nullable', 'string', 'max:1000'],
            'items' => [$req, 'array', 'min:1', 'max:50'],
            'items.*.variant_id' => ['required', 'uuid'],
            'items.*.quantity' => ['required', 'integer', 'min:1', 'max:1000'],
            'items.*.unit_price_minor' => ['nullable', 'integer', 'min:0'],
        ];
    }
}
