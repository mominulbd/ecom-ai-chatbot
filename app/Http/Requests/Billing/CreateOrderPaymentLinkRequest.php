<?php

declare(strict_types=1);

namespace App\Http\Requests\Billing;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** Advance-payment link for an order (any member may send one from the inbox/order). */
class CreateOrderPaymentLinkRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('access-workspace') ?? false;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'amount_minor' => ['nullable', 'integer', 'min:100'],
            'method' => ['nullable', Rule::in(['bkash', 'nagad'])],
        ];
    }
}
