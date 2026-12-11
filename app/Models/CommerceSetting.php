<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToWorkspace;

/**
 * Per-workspace commerce settings: stock rules, free delivery, invoice size, order prefix.
 */
class CommerceSetting extends BaseModel
{
    use BelongsToWorkspace;

    /** Default stock rules (Figma Inventory → স্টক নিয়ম). */
    public const array DEFAULT_STOCK_RULES = [
        'reserve_on_confirm' => true,
        'release_pending_after_24h' => true,
        'hide_from_ai_when_sold_out' => true,
        'notify_low_stock' => true,
        'allow_oversell' => false,
    ];

    /** @var array<string, mixed> */
    protected $attributes = ['stock_rules' => '{}'];

    protected function casts(): array
    {
        return [
            'stock_rules' => 'array',
            'low_stock_threshold' => 'integer',
            'free_delivery_threshold_minor' => 'integer',
            'free_delivery_inside_dhaka_only' => 'boolean',
            'advance_for_high_risk' => 'boolean',
            'return_window_days' => 'integer',
            'auto_cancel_hours' => 'integer',
        ];
    }

    /** The current workspace's settings (created with defaults on first use). */
    public static function current(): self
    {
        $s = self::query()->firstOrCreate([], ['low_stock_threshold' => 5]);
        $s->wasRecentlyCreated = false;

        return $s;
    }

    public function rule(string $key): bool
    {
        return (bool) ($this->stock_rules[$key] ?? self::DEFAULT_STOCK_RULES[$key] ?? false);
    }

    /**
     * @return array<string, bool>
     */
    public function rules(): array
    {
        return array_map('boolval', array_merge(self::DEFAULT_STOCK_RULES, array_intersect_key($this->stock_rules ?? [], self::DEFAULT_STOCK_RULES)));
    }
}
