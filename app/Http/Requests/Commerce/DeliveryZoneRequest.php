<?php

declare(strict_types=1);

namespace App\Http\Requests\Commerce;

use App\Enums\DeliveryZoneKind;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** Create / update a delivery zone (owner, admin). Charges in poisha; cod_fee_bps 100 = 1%. */
class DeliveryZoneRequest extends FormRequest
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
            'kind' => [$req, Rule::enum(DeliveryZoneKind::class)],
            'district' => ['nullable', 'string', 'max:60', Rule::requiredIf($this->input('kind') === 'district')],
            'name' => [$req, 'string', 'max:80'],
            'description' => ['nullable', 'string', 'max:300'],
            'areas' => ['sometimes', 'array', 'max:200'],
            'areas.*' => ['string', 'max:60'],
            'charge_minor' => [$req, 'integer', 'min:0', 'max:10000000'],
            'per_kg_minor' => ['sometimes', 'integer', 'min:0', 'max:1000000'],
            'cod_fee_bps' => ['sometimes', 'integer', 'min:0', 'max:1000'],
            'min_days' => ['nullable', 'integer', 'min:0', 'max:60'],
            'max_days' => ['nullable', 'integer', 'min:0', 'max:60'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }
}
