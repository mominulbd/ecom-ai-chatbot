<?php

declare(strict_types=1);

namespace App\Http\Requests\Billing;

use App\Enums\Billing\BillingCycle;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** Price a checkout (VAT split, promo code) without starting it. */
class QuoteRequest extends FormRequest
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
            'credits' => ['required_if:purpose,topup', 'nullable', 'integer'],
            'coupon' => ['nullable', 'string', 'max:32'],
        ];
    }

    /**
     * The validated input in the shape Pricing::quote() takes.
     *
     * @return array{purpose: string, plan_key: string|null, billing_cycle: string|null, credits: int|null, coupon: string|null}
     */
    public function payload(): array
    {
        return [
            'purpose' => $this->validated('purpose'),
            'plan_key' => $this->validated('plan_key'),
            'billing_cycle' => $this->validated('billing_cycle'),
            'credits' => $this->validated('credits'),
            'coupon' => $this->validated('coupon'),
        ];
    }
}
