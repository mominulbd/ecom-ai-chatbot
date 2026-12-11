<?php

declare(strict_types=1);

namespace App\Http\Requests\Commerce;

use App\Enums\StockMovementReason;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Manual stock adjustment. mode "add": quantity is ± delta; mode "set": quantity is the new on-hand total.
 */
class AdjustStockRequest extends FormRequest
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
        return [
            'reason' => ['required', Rule::in(array_map(fn ($r) => $r->value, StockMovementReason::manual()))],
            'mode' => ['required', Rule::in(['add', 'set'])],
            'note' => ['nullable', 'string', 'max:500'],
            'items' => ['required', 'array', 'min:1', 'max:200'],
            'items.*.variant_id' => ['required', 'uuid'],
            'items.*.quantity' => ['required', 'integer', 'min:-1000000', 'max:1000000'],
        ];
    }

    /**
     * The validated input in the shape AdjustStock::handle() takes.
     *
     * @return array{reason: string, mode: string, note: string|null, items: list<array{variant_id: string, quantity: int}>}
     */
    public function payload(): array
    {
        return [
            'reason' => $this->validated('reason'),
            'mode' => $this->validated('mode'),
            'note' => $this->validated('note'),
            'items' => $this->validated('items'),
        ];
    }
}
