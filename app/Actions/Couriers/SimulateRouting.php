<?php

declare(strict_types=1);

namespace App\Actions\Couriers;

use App\Models\CustomerRiskCheck;
use App\Models\Order;

/**
 * "গত ৩০ দিনে টেস্ট করুন": replays the current rules on the last 30 days of confirmed+ orders.
 */
final class SimulateRouting
{
    public function __construct(private ResolveCourierRoute $router) {}

    /**
     * @return array{orders: int, by_rule: array<string, int>, by_courier: array<string, int>, by_action: array<string, int>}
     */
    public function handle(): array
    {
        $orders = Order::query()->where('created_at', '>=', now()->subDays(30))->whereNotIn('status', ['draft'])->limit(2000)->get();
        $risks = CustomerRiskCheck::query()->whereIn('phone', $orders->pluck('customer_phone')->filter()->unique())->get()->keyBy('phone');
        $byRule = $byCourier = $byAction = [];
        foreach ($orders as $o) {
            $r = $this->router->handle($o, $risks[$o->customer_phone] ?? null);
            $byRule[$r['rule_id'] ?? 'default'] = ($byRule[$r['rule_id'] ?? 'default'] ?? 0) + 1;
            $c = $r['courier']->value ?? 'none';
            $byCourier[$c] = ($byCourier[$c] ?? 0) + 1;
            $byAction[$r['action']->value] = ($byAction[$r['action']->value] ?? 0) + 1;
        }

        return ['orders' => $orders->count(), 'by_rule' => $byRule, 'by_courier' => $byCourier, 'by_action' => $byAction];
    }
}
