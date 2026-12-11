<?php

declare(strict_types=1);

namespace App\Http\Requests\Couriers;

use App\Enums\Couriers\CourierCode;
use App\Enums\Couriers\CourierZone;
use Illuminate\Validation\Rule;

class ConnectCourierRequest extends ManageCouriersRequest
{
    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'courier' => ['required', Rule::enum(CourierCode::class)],
            'api_key' => ['nullable', 'string', 'max:500'],
            'secret_key' => ['nullable', 'string', 'max:500'],
            'client_id' => ['nullable', 'string', 'max:255'],
            'client_secret' => ['nullable', 'string', 'max:500'],
            'client_context' => ['nullable', 'string', 'max:255'],
            'username' => ['nullable', 'string', 'max:255'],
            'password' => ['nullable', 'string', 'max:255'],
            'access_token' => ['nullable', 'string', 'max:4000'],
            'store_id' => ['nullable', 'string', 'max:64'],
            'store_name' => ['nullable', 'string', 'max:255'],
            'usage_label' => ['nullable', 'string', 'max:120'],
            'is_default' => ['sometimes', 'boolean'],
            'is_backup' => ['sometimes', 'boolean'],
            'cod_sync' => ['sometimes', 'boolean'],
            'zones' => ['sometimes', 'array'],
            'zones.*' => [Rule::enum(CourierZone::class)],
        ];
    }

    public function courier(): CourierCode
    {
        return CourierCode::from((string) $this->validated('courier'));
    }
}
