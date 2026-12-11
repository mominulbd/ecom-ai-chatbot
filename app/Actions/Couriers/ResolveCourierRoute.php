<?php

declare(strict_types=1);

namespace App\Actions\Couriers;

use App\Enums\Couriers\CourierCode;
use App\Enums\Couriers\CourierZone;
use App\Enums\Couriers\RiskTier;
use App\Enums\Couriers\RoutingAction;
use App\Enums\Couriers\RoutingCondition;
use App\Models\CourierAccount;
use App\Models\CourierRoutingRule;
use App\Models\CourierSetting;
use App\Models\CustomerRiskCheck;
use App\Models\Order;
use App\Services\Couriers\Data\ParcelRequest;

/**
 * Smart routing: walks the active rules top to bottom and returns the first match. Rules pointing at a
 * courier that is not connected are skipped. Without a match (or with auto-select off) the default
 * courier is used. The risk tier can override the action (hold / team call / advance charge).
 */
final class ResolveCourierRoute
{
    /**
     * @return array{action: RoutingAction, courier: CourierCode|null, backup: CourierCode|null, rule_id: string|null, reason: string}
     */
    public function handle(Order $order, ?CustomerRiskCheck $risk = null, ?int $weightGrams = null): array
    {
        $settings = CourierSetting::current();
        $connected = CourierAccount::query()->where('status', 'connected')->where('courier', '!=', CourierCode::BdCourier->value)->get()->keyBy(fn ($a) => $a->courier->value);
        $default = $connected->firstWhere('is_default', true) ?? $connected->first();
        $backup = $connected->first(fn ($a) => $a->is_backup && $a->id !== $default?->id);

        if ($settings->auto_select) {
            $zone = CourierZone::forAddress($order->district, $order->area);
            $cod = ParcelRequest::codFor($order);
            $weight = $weightGrams ?? $settings->default_weight_grams;
            $rules = CourierRoutingRule::query()->where('is_active', true)->orderBy('position')->get();
            foreach ($rules as $rule) {
                if (! $this->matches($rule, $order, $zone, $cod, $weight, $risk)) {
                    continue;
                }
                $courier = $rule->courier && $connected->has($rule->courier->value) ? $rule->courier : null;
                if ($rule->action === RoutingAction::Book && ! $courier) {
                    continue; // rule's courier not connected → keep looking
                }
                $ruleBackup = $rule->backup_courier && $connected->has($rule->backup_courier->value) ? $rule->backup_courier : $backup?->courier;

                return $this->withRisk([
                    'action' => $rule->action,
                    'courier' => $courier ?? $default?->courier,
                    'backup' => $ruleBackup,
                    'rule_id' => $rule->id,
                    'reason' => 'rule_'.$rule->position,
                ], $risk, $settings);
            }
        }

        return $this->withRisk([
            'action' => RoutingAction::Book,
            'courier' => $default?->courier,
            'backup' => $backup?->courier,
            'rule_id' => null,
            'reason' => 'default',
        ], $risk, $settings);
    }

    /**
     * @param  array{action: RoutingAction, courier: CourierCode|null, backup: CourierCode|null, rule_id: string|null, reason: string}  $route
     * @return array{action: RoutingAction, courier: CourierCode|null, backup: CourierCode|null, rule_id: string|null, reason: string}
     */
    private function withRisk(array $route, ?CustomerRiskCheck $risk, CourierSetting $settings): array
    {
        if (! $risk || ! $settings->risk_check_enabled) {
            return $route;
        }
        if ($risk->tier === RiskTier::Hold) {
            return ['action' => RoutingAction::Hold, 'reason' => 'risk_hold'] + $route;
        }
        if ($route['action'] !== RoutingAction::Book) {
            return $route;
        }
        $override = match ($risk->tier) {
            RiskTier::Risky => RoutingAction::AdvanceThenBook,
            RiskTier::Caution, RiskTier::New => RoutingAction::TeamCall,
            RiskTier::Safe => null,
        };

        return $override ? ['action' => $override, 'reason' => 'risk_'.$risk->tier->value] + $route : $route;
    }

    public function matches(CourierRoutingRule $rule, Order $order, CourierZone $zone, int $codMinor, int $weightGrams, ?CustomerRiskCheck $risk): bool
    {
        $p = $rule->params ?? [];

        return match ($rule->condition) {
            RoutingCondition::Default => true,
            RoutingCondition::Zone => in_array($zone->value, (array) ($p['zones'] ?? []), true),
            RoutingCondition::District => in_array(mb_strtolower((string) $order->district), array_map('mb_strtolower', (array) ($p['districts'] ?? [])), true),
            RoutingCondition::WeightOrValue => (isset($p['weight_grams_gt']) && $weightGrams > (int) $p['weight_grams_gt'])
                || (isset($p['value_minor_gt']) && (int) $order->total_minor > (int) $p['value_minor_gt']),
            RoutingCondition::CodAbove => $codMinor > (int) ($p['cod_minor_gt'] ?? PHP_INT_MAX),
            RoutingCondition::SuccessBelow => $risk !== null && $risk->success_rate !== null && $risk->success_rate < (int) ($p['rate_lt'] ?? 0),
        };
    }
}
