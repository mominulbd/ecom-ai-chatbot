<?php

declare(strict_types=1);

namespace App\Actions\Commerce;

use App\Models\CommerceSetting;
use App\Support\Audit;
use Illuminate\Support\Arr;

final class UpdateCommerceSettings
{
    /**
     * @param  array<string, mixed>  $data
     */
    public function handle(array $data): CommerceSetting
    {
        $s = CommerceSetting::current();
        $attrs = Arr::only($data, ['low_stock_threshold', 'free_delivery_threshold_minor', 'free_delivery_inside_dhaka_only', 'advance_for_high_risk', 'order_prefix', 'invoice_size', 'return_window_days', 'auto_cancel_hours']);
        if (isset($data['stock_rules'])) {
            $attrs['stock_rules'] = array_merge($s->rules(), array_intersect_key(array_map('boolval', $data['stock_rules']), CommerceSetting::DEFAULT_STOCK_RULES));
        }
        $s->fill($attrs)->save();
        Audit::record('commerce.settings_updated', $s, ['fields' => array_keys($attrs)]);

        return $s;
    }
}
