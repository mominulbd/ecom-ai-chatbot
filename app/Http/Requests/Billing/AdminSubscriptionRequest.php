<?php

declare(strict_types=1);

namespace App\Http\Requests\Billing;

use App\Enums\Billing\BillingCycle;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** Admin console: change plan, extend, comp days, adjust credits, record a manual payment. A reason is required. */
class AdminSubscriptionRequest extends FormRequest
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
            'action' => ['required', Rule::in(['change_plan', 'extend', 'comp', 'credits', 'manual_payment'])],
            'plan_key' => ['required_if:action,change_plan', 'nullable', 'string', Rule::exists('plans', 'key')],
            'billing_cycle' => ['nullable', Rule::enum(BillingCycle::class)],
            'days' => ['required_if:action,extend', 'required_if:action,comp', 'nullable', 'integer', 'between:1,366'],
            'credits' => ['required_if:action,credits', 'nullable', 'integer', 'between:-100000,100000', 'not_in:0'],
            'amount_minor' => ['nullable', 'integer', 'min:0'],
            'trx_id' => ['nullable', 'string', 'max:40'],
            'reason' => ['required', 'string', 'min:3', 'max:500'],
        ];
    }

    /**
     * The validated input in the shape AdminUpdateSubscription::handle() takes.
     *
     * @return array{action: string, plan_key: string|null, days: int|null, credits: int|null, amount_minor: int|null, trx_id: string|null, billing_cycle: string|null, reason: string}
     */
    public function payload(): array
    {
        return [
            'action' => $this->validated('action'),
            'plan_key' => $this->validated('plan_key'),
            'days' => $this->validated('days'),
            'credits' => $this->validated('credits'),
            'amount_minor' => $this->validated('amount_minor'),
            'trx_id' => $this->validated('trx_id'),
            'billing_cycle' => $this->validated('billing_cycle'),
            'reason' => $this->validated('reason'),
        ];
    }
}
