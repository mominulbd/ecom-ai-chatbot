<?php

declare(strict_types=1);

namespace App\Http\Requests\Couriers;

use App\Enums\Couriers\CourierCode;
use App\Enums\Couriers\CourierZone;
use App\Enums\Couriers\RoutingAction;
use App\Enums\Couriers\RoutingCondition;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class SaveRoutingRulesRequest extends ManageCouriersRequest
{
    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'rules' => ['present', 'array', 'max:20'],
            'rules.*.id' => ['nullable', 'uuid'],
            'rules.*.condition' => ['required', Rule::enum(RoutingCondition::class)],
            'rules.*.params' => ['nullable', 'array'],
            'rules.*.params.zones' => ['nullable', 'array'],
            'rules.*.params.zones.*' => [Rule::enum(CourierZone::class)],
            'rules.*.params.districts' => ['nullable', 'array'],
            'rules.*.params.districts.*' => ['string', 'max:64'],
            'rules.*.params.weight_grams_gt' => ['nullable', 'integer', 'min:0'],
            'rules.*.params.value_minor_gt' => ['nullable', 'integer', 'min:0'],
            'rules.*.params.cod_minor_gt' => ['nullable', 'integer', 'min:0'],
            'rules.*.params.rate_lt' => ['nullable', 'integer', 'min:1', 'max:100'],
            'rules.*.action' => ['required', Rule::enum(RoutingAction::class)],
            'rules.*.courier' => ['nullable', Rule::enum(CourierCode::class), Rule::notIn([CourierCode::BdCourier->value])],
            'rules.*.backup_courier' => ['nullable', Rule::enum(CourierCode::class), Rule::notIn([CourierCode::BdCourier->value])],
            'rules.*.is_active' => ['sometimes', 'boolean'],
        ];
    }

    /**
     * @return array<int, \Closure>
     */
    public function after(): array
    {
        return [function (Validator $v): void {
            foreach ((array) $this->input('rules', []) as $i => $r) {
                if (($r['action'] ?? null) === RoutingAction::Book->value && empty($r['courier'])) {
                    $v->errors()->add("rules.$i.courier", __('couriers.errors.rule_courier_required'));
                }
            }
        }];
    }
}
