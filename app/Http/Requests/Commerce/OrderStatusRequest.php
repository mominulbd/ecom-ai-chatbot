<?php

declare(strict_types=1);

namespace App\Http\Requests\Commerce;

use App\Enums\OrderStatus;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** Change one order's status (or many with `order_ids`). Cancelling needs `note` (the reason). */
class OrderStatusRequest extends FormRequest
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
        return [
            'status' => ['required', Rule::enum(OrderStatus::class)],
            'note' => [Rule::requiredIf($this->input('status') === 'cancelled'), 'nullable', 'string', 'max:500'],
            'confirmation_method' => ['nullable', Rule::in(['button', 'call', 'manual'])],
            'order_ids' => ['sometimes', 'array', 'min:1', 'max:200'],
            'order_ids.*' => ['uuid'],
        ];
    }
}
