<?php

declare(strict_types=1);

namespace App\Http\Requests\Billing;

use Illuminate\Foundation\Http\FormRequest;

class AdminMarkPaidRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('platform-admin') ?? false;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'trx_id' => ['nullable', 'string', 'max:40'],
            'note' => ['required', 'string', 'min:3', 'max:500'],
        ];
    }
}
