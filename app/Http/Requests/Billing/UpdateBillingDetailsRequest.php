<?php

declare(strict_types=1);

namespace App\Http\Requests\Billing;

use Illuminate\Foundation\Http\FormRequest;

/** Buyer tax details for invoices (BIN is 13 digits, optionally written 9-4). */
class UpdateBillingDetailsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('billing.manage') ?? false;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'name' => ['sometimes', 'nullable', 'string', 'max:160'],
            'bin' => ['sometimes', 'nullable', 'string', 'regex:/^[0-9০-৯]{9}-?[0-9০-৯]{4}$/u'],
            'address' => ['sometimes', 'nullable', 'string', 'max:255'],
            'email' => ['sometimes', 'nullable', 'email', 'max:160'],
        ];
    }
}
