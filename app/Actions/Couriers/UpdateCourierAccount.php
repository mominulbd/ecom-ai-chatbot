<?php

declare(strict_types=1);

namespace App\Actions\Couriers;

use App\Enums\Couriers\RoutingAction;
use App\Enums\Couriers\RoutingCondition;
use App\Models\CourierAccount;
use App\Models\CourierRoutingRule;
use App\Support\Audit;
use Illuminate\Support\Arr;

/**
 * Non-secret settings of a connected courier (store, usage label, zones, backup, COD sync, default).
 * Choosing zones updates the "zone = …" routing rules to this courier (Figma CarryBee drawer: "নিয়ম ২ এই জোনে
 * CarryBee দিয়ে আপডেট হবে"); a zone without a rule gets one, inserted above the default rule.
 */
final class UpdateCourierAccount
{
    /**
     * @param  array<string, mixed>  $data
     */
    public function handle(CourierAccount $account, array $data): CourierAccount
    {
        $account->fill(Arr::only($data, ['store_id', 'store_name', 'usage_label', 'is_backup']));
        $settings = $account->settings ?? [];
        foreach (['zones', 'cod_sync', 'delivery_type', 'pickup_area_id'] as $k) {
            if (array_key_exists($k, $data)) {
                $settings[$k] = $data[$k];
            }
        }
        $account->settings = $settings;
        $account->save();
        if (array_key_exists('zones', $data)) {
            $this->syncZoneRules($account, array_values((array) $data['zones']));
        }
        if (($data['is_default'] ?? false) === true) {
            (new SetDefaultCourier)->handle($account);
        }
        Audit::record('courier.updated', $account, ['fields' => array_keys($data)]);

        return $account->refresh();
    }

    /**
     * @param  list<string>  $zones
     */
    public function syncZoneRules(CourierAccount $account, array $zones): void
    {
        foreach ($zones as $zone) {
            $rule = CourierRoutingRule::query()->where('condition', RoutingCondition::Zone->value)->orderBy('position')->get()
                ->first(fn (CourierRoutingRule $r) => in_array($zone, (array) ($r->params['zones'] ?? []), true));
            if ($rule) {
                $rule->forceFill(['courier' => $account->courier, 'action' => RoutingAction::Book, 'is_active' => true])->save();

                continue;
            }
            $default = CourierRoutingRule::query()->where('condition', RoutingCondition::Default->value)->orderBy('position')->first();
            $position = $default->position ?? ((int) CourierRoutingRule::query()->max('position') + 1);
            CourierRoutingRule::query()->where('position', '>=', $position)->increment('position');
            CourierRoutingRule::query()->create([
                'position' => $position, 'condition' => RoutingCondition::Zone, 'params' => ['zones' => [$zone]],
                'action' => RoutingAction::Book, 'courier' => $account->courier, 'is_active' => true,
            ]);
        }
    }
}
