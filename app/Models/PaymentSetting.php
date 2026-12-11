<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToWorkspace;
use App\Support\Tenancy\CurrentWorkspace;

/**
 * The merchant's customer payment methods (COD, bKash, Nagad, Rocket, bank, card) and advance-payment rules.
 * `credentials` (merchant gateway keys) is encrypted and never exposed.
 *
 * @property string $id
 * @property string $workspace_id
 * @property array<string, array<string, mixed>> $methods
 * @property array<string, mixed> $rules
 * @property array<string, mixed>|null $credentials
 */
class PaymentSetting extends BaseModel
{
    use BelongsToWorkspace;

    public const array METHODS = ['cod', 'bkash', 'nagad', 'rocket', 'bank', 'card'];

    public const array DEFAULT_METHODS = [
        'cod' => ['enabled' => true, 'cod_limit_minor' => 1500000, 'advance_outside_dhaka' => true],
        'bkash' => ['enabled' => false, 'number' => null, 'auto_verify' => true],
        'nagad' => ['enabled' => false, 'number' => null],
        'rocket' => ['enabled' => false, 'number' => null, 'account_type' => 'personal'],
        'bank' => ['enabled' => false, 'bank_name' => null, 'account_name' => null, 'account_number' => null, 'branch' => null],
        'card' => ['enabled' => false],
    ];

    public const array DEFAULT_RULES = [
        'advance_mode' => 'outside_dhaka', // never | outside_dhaka | all
        'fraud_threshold_enabled' => true,
        'fraud_threshold' => 50, // courier success-rate percent
        'advance_amount' => 'delivery_charge', // delivery_charge | percent_10 | full
        'auto_verify' => true,
        'manual_verify_roles' => ['owner', 'admin'],
        'reminder_2h' => true,
    ];

    /** @var array<string, string> */
    protected $attributes = ['methods' => '{}', 'rules' => '{}'];

    protected $hidden = ['credentials'];

    protected function casts(): array
    {
        return [
            'methods' => 'array',
            'rules' => 'array',
            'credentials' => 'encrypted:array',
        ];
    }

    /** The current workspace's settings (created with defaults on first use). */
    public static function current(): self
    {
        $setting = self::query()->forWorkspace((string) CurrentWorkspace::id())->first() ?? self::query()->create([]);
        $setting->wasRecentlyCreated = false; // an implicit default row, not a resource the caller created

        return $setting;
    }

    /**
     * @return array<string, array<string, mixed>>
     */
    public function resolvedMethods(): array
    {
        $out = [];
        foreach (self::DEFAULT_METHODS as $key => $defaults) {
            $out[$key] = array_merge($defaults, (array) ($this->methods[$key] ?? []));
        }

        return $out;
    }

    /**
     * @return array<string, mixed>
     */
    public function resolvedRules(): array
    {
        return array_merge(self::DEFAULT_RULES, array_intersect_key($this->rules ?? [], self::DEFAULT_RULES));
    }

    public function methodEnabled(string $key): bool
    {
        return (bool) ($this->resolvedMethods()[$key]['enabled'] ?? false);
    }

    /** Whether merchant gateway credentials are on file for a gateway (bkash | sslcommerz). */
    public function hasCredentials(string $gateway): bool
    {
        return ! empty(($this->credentials ?? [])[$gateway]);
    }
}
