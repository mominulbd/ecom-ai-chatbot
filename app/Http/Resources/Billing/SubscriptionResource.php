<?php

declare(strict_types=1);

namespace App\Http\Resources\Billing;

use App\Models\Subscription;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * The workspace's pass. `status`: trialing | active | grace | free. `days_left` counts to the trial end,
 * paid-through date or grace end.
 *
 * @mixin Subscription
 */
class SubscriptionResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'plan_key' => $this->plan_key,
            'status' => $this->status->value,
            'billing_cycle' => $this->billing_cycle->value,
            'current_period_start' => $this->current_period_start->toIso8601String(),
            'current_period_end' => $this->current_period_end->toIso8601String(),
            'ends_at' => $this->ends_at?->toIso8601String(),
            'trial_ends_at' => $this->trial_ends_at?->toIso8601String(),
            'grace_ends_at' => $this->grace_ends_at?->toIso8601String(),
            'days_left' => $this->daysLeft(),
            'ai_replies_quota' => $this->ai_replies_quota,
            'credit_balance' => $this->credit_balance,
            /** @var array<string, int> */
            'addons' => (object) ($this->addons ?? []),
            /** @var array{name?: string|null, bin?: string|null, address?: string|null, email?: string|null} */
            'billing_details' => (object) ($this->billing_details ?? []),
            'last_payment_method' => $this->last_payment_method,
            'last_payment_label' => $this->last_payment_label,
            'ai_active' => $this->aiActive(),
        ];
    }
}
