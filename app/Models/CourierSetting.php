<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToWorkspace;

/**
 * Per-workspace booking defaults and fraud-check options (one row per workspace).
 */
class CourierSetting extends BaseModel
{
    use BelongsToWorkspace;

    protected function casts(): array
    {
        return [
            'auto_select' => 'boolean',
            'auto_book_on_confirm' => 'boolean',
            'default_weight_grams' => 'integer',
            'fallback_enabled' => 'boolean',
            'send_tracking_link' => 'boolean',
            'risk_check_enabled' => 'boolean',
            'new_customer_caution' => 'boolean',
            'show_risk_badge' => 'boolean',
            'block_reported' => 'boolean',
            'monthly_check_quota' => 'integer',
        ];
    }

    /** The current workspace's settings (created with defaults on first use). */
    public static function current(): self
    {
        $s = self::query()->first();
        if ($s) {
            return $s;
        }
        $s = self::query()->create([]);
        $s->refresh(); // load DB defaults (toggles, default weight, quota)
        $s->wasRecentlyCreated = false;

        return $s;
    }
}
