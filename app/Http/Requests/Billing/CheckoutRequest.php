<?php

declare(strict_types=1);

namespace App\Http\Requests\Billing;

use App\Enums\Billing\BillingCycle;
use App\Enums\Billing\CheckoutMethod;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** Start a SaaS checkout: a plan pass or a top-up pack, paid by bKash / Nagad / card / Rocket (or manual TrxID). */
class CheckoutRequest extends FormRequest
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
            'purpose' => ['required', Rule::in(['plan', 'topup'])],
            'plan_key' => ['required_if:purpose,plan', 'nullable', 'string', 'max:32'],
            'billing_cycle' => ['nullable', Rule::enum(BillingCycle::class)],
            'credits' => ['required_if:purpose,topup', 'nullable', 'integer', Rule::in(array_column(config('billing.topup_packs'), 'credits'))],
            'method' => ['required', Rule::enum(CheckoutMethod::class)],
            'coupon' => ['nullable', 'string', 'max:32'],
            'trx_id' => ['required_if:method,manual', 'nullable', 'string', 'max:40'],
            'payer_number' => ['nullable', 'string', 'max:20'],
            'bin' => ['nullable', 'string', 'max:20'],
        ];
    }

    /**
     * The validated input in the shape StartCheckout::handle() takes.
     *
     * @return array{purpose: string, plan_key: string|null, billing_cycle: string|null, credits: int|null, method: string, coupon: string|null, trx_id: string|null, payer_number: string|null, bin: string|null}
     */
    public function payload(): array
    {
        return [
            'purpose' => $this->validated('purpose'),
            'plan_key' => $this->validated('plan_key'),
            'billing_cycle' => $this->validated('billing_cycle'),
            'credits' => $this->validated('credits'),
            'method' => $this->validated('method'),
            'coupon' => $this->validated('coupon'),
            'trx_id' => $this->validated('trx_id'),
            'payer_number' => $this->validated('payer_number'),
            'bin' => $this->validated('bin'),
        ];
    }
}
