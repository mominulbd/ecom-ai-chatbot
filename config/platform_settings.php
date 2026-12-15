<?php

declare(strict_types=1);

use App\Services\Workspace\AdminStats;

/*
|--------------------------------------------------------------------------
| Platform settings registry (Admin → Platform settings, Figma 40:34154)
|--------------------------------------------------------------------------
|
| Typed, operator-editable settings. Read them with App\Support\Platform\PlatformSetting::get($key, $default)
| (always pass the code default) or ::value($key) (registry default). Values live in `platform_settings`
| behind a forever cache that is busted on save; every change writes `platform_setting_changes` and the
| audit log. Only Super Admins can change them.
|
| type:    float | int | string | price_table
| default: the value used while nothing is stored. `default_config` reads another config key instead;
|          `price_table` defaults are built from config('ai-models.prices').
| rules:   Laravel validation rules for the value (price_table rows are validated by PlatformSetting).
|
*/

return [

    'groups' => [
        'rates' => 'Rates & pricing',
        'limits' => 'Default limits',
        'tax' => 'Tax & invoicing',
    ],

    'settings' => [

        'llm.prices' => [
            'group' => 'rates',
            'type' => 'price_table',
            'label' => 'LLM price table',
            'hint' => 'USD per 1M tokens (audio per minute). Used for Usage & AI cost and margin.',
            'rules' => ['required', 'array', 'min:1', 'max:100'],
        ],

        'fx.bdt_per_usd' => [
            'group' => 'rates',
            'type' => 'float',
            'label' => 'USD → BDT rate',
            'hint' => 'Converts USD AI cost to BDT across the console.',
            'default' => AdminStats::BDT_PER_USD,
            'rules' => ['required', 'numeric', 'min:1', 'max:1000'],
        ],

        'whatsapp.onboarding_cap' => [
            'group' => 'limits',
            'type' => 'int',
            'label' => 'WhatsApp onboarding cap',
            'hint' => 'Embedded Signups per rolling 7 days, as granted by Meta (10, or 200 after the tier upgrade).',
            'default' => 10,
            'rules' => ['required', 'integer', 'in:10,200'],
        ],

        'vat.rate_percent' => [
            'group' => 'tax',
            'type' => 'float',
            'label' => 'VAT rate (%)',
            'hint' => 'Shown on invoices (Mushak-6.3). Prices are VAT inclusive.',
            'default' => 15,
            'rules' => ['required', 'numeric', 'min:0', 'max:100'],
        ],

        'invoice.seller_bin' => [
            'group' => 'tax',
            'type' => 'string',
            'label' => 'Company BIN',
            'hint' => 'Seller Business Identification Number printed on invoices.',
            'default_config' => 'billing.seller.bin',
            'rules' => ['required', 'string', 'regex:/^[0-9]{9}-?[0-9]{4}$/'],
        ],

    ],

];
