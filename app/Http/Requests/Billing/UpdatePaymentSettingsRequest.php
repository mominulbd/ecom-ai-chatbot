<?php

declare(strict_types=1);

namespace App\Http\Requests\Billing;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** Settings → Payment methods (owner/admin). Partial updates: send only what changed. */
class UpdatePaymentSettingsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('manage-workspace') ?? false;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $phone = ['nullable', 'string', 'regex:/^(\+?880|0)1[3-9]\d{8}$/'];

        return [
            'methods' => ['sometimes', 'array'],
            'methods.*.enabled' => ['sometimes', 'boolean'],
            'methods.cod.cod_limit_minor' => ['sometimes', 'nullable', 'integer', 'min:0', 'max:100000000'],
            'methods.cod.advance_outside_dhaka' => ['sometimes', 'boolean'],
            'methods.bkash.number' => ['sometimes', ...$phone],
            'methods.bkash.auto_verify' => ['sometimes', 'boolean'],
            'methods.nagad.number' => ['sometimes', ...$phone],
            'methods.rocket.number' => ['sometimes', 'nullable', 'string', 'max:20'],
            'methods.rocket.account_type' => ['sometimes', Rule::in(['personal', 'merchant'])],
            'methods.bank.bank_name' => ['sometimes', 'nullable', 'string', 'max:80'],
            'methods.bank.account_name' => ['sometimes', 'nullable', 'string', 'max:120'],
            'methods.bank.account_number' => ['sometimes', 'nullable', 'string', 'max:40'],
            'methods.bank.branch' => ['sometimes', 'nullable', 'string', 'max:80'],
            'rules' => ['sometimes', 'array'],
            'rules.advance_mode' => ['sometimes', Rule::in(['never', 'outside_dhaka', 'all'])],
            'rules.fraud_threshold_enabled' => ['sometimes', 'boolean'],
            'rules.fraud_threshold' => ['sometimes', 'integer', 'between:1,100'],
            'rules.advance_amount' => ['sometimes', Rule::in(['delivery_charge', 'percent_10', 'full'])],
            'rules.auto_verify' => ['sometimes', 'boolean'],
            'rules.manual_verify_roles' => ['sometimes', 'array'],
            'rules.manual_verify_roles.*' => [Rule::in(['owner', 'admin', 'agent'])],
            'rules.reminder_2h' => ['sometimes', 'boolean'],
            'credentials' => ['sometimes', 'array'],
            'credentials.bkash' => ['sometimes', 'array'],
            'credentials.bkash.app_key' => ['required_with:credentials.bkash', 'string', 'max:200'],
            'credentials.bkash.app_secret' => ['required_with:credentials.bkash', 'string', 'max:200'],
            'credentials.bkash.username' => ['required_with:credentials.bkash', 'string', 'max:200'],
            'credentials.bkash.password' => ['required_with:credentials.bkash', 'string', 'max:200'],
            'credentials.bkash.sandbox' => ['sometimes', 'boolean'],
            'credentials.sslcommerz' => ['sometimes', 'array'],
            'credentials.sslcommerz.store_id' => ['required_with:credentials.sslcommerz', 'string', 'max:200'],
            'credentials.sslcommerz.store_password' => ['required_with:credentials.sslcommerz', 'string', 'max:200'],
            'credentials.sslcommerz.sandbox' => ['sometimes', 'boolean'],
        ];
    }
}
