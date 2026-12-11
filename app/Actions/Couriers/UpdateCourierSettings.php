<?php

declare(strict_types=1);

namespace App\Actions\Couriers;

use App\Models\CourierSetting;
use App\Support\Audit;
use Illuminate\Support\Arr;

final class UpdateCourierSettings
{
    public const array FIELDS = [
        'auto_select', 'auto_book_on_confirm', 'pickup_address', 'default_weight_grams', 'delivery_note',
        'fallback_enabled', 'send_tracking_link', 'risk_check_enabled', 'new_customer_caution', 'show_risk_badge', 'block_reported',
    ];

    /**
     * @param  array<string, mixed>  $data
     */
    public function handle(array $data): CourierSetting
    {
        $s = CourierSetting::current();
        $s->fill(Arr::only($data, self::FIELDS))->save();
        Audit::record('couriers.settings_updated', $s, ['fields' => array_keys(Arr::only($data, self::FIELDS))]);

        return $s;
    }
}
