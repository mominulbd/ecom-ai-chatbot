<?php

declare(strict_types=1);

/*
| Billing (SaaS plans, passes, payments). Owned by the billing feature.
| Plans themselves live in the `plans` table (seeded by BillingSeeder, editable in /admin/billing).
*/

return [
    'trial_plan' => 'growth',
    'trial_days' => (int) env('BILLING_TRIAL_DAYS', 14),
    'trial_ai_replies' => (int) env('BILLING_TRIAL_AI_REPLIES', 500),
    'cycle_days' => 30,
    'annual_days' => 360, // pay 10, get 12 × 30-day passes
    'grace_days' => (int) env('BILLING_GRACE_DAYS', 5),
    'reminder_days' => [3, 1, 0], // T-3, T-1, T-0
    'usage_alerts' => [80, 100], // percent of the cycle's AI replies
    'vat_rate_bp' => 1500, // 15% VAT, prices are VAT inclusive

    // Top-up packs (credits never expire while the account is active).
    'topup_packs' => [
        ['credits' => 500, 'price_minor' => 25000],
        ['credits' => 2500, 'price_minor' => 100000, 'badge' => 'popular'],
        ['credits' => 10000, 'price_minor' => 350000, 'badge' => 'season'],
    ],

    // Monthly add-ons (price per 30 days).
    'addons' => [
        'seats' => ['price_minor' => 20000],
        'fb_ig' => ['price_minor' => 30000],
        'wa_numbers' => ['price_minor' => 40000],
    ],

    // Seller shown on invoices (Mushak-6.3). Placeholders until the company is registered.
    'seller' => [
        'name' => env('BILLING_SELLER_NAME', 'Ecom AI Chat Technologies Ltd.'),
        'bin' => env('BILLING_SELLER_BIN', '001234567-0201'),
        'address' => env('BILLING_SELLER_ADDRESS', 'গুলশান-২, ঢাকা ১২১২'),
    ],

    // Manual payments (pilot): merchants send money and submit a TrxID; a platform admin marks it paid.
    'manual' => [
        'enabled' => (bool) env('BILLING_MANUAL_PAYMENTS', true),
        'bkash_number' => env('BILLING_MANUAL_BKASH', '01700-000000'),
    ],

    'gateways' => [
        'sslcommerz' => [
            'store_id' => env('SSLCOMMERZ_STORE_ID', 'testbox'),
            'store_password' => env('SSLCOMMERZ_STORE_PASSWORD', 'qwerty'),
            'sandbox' => (bool) env('SSLCOMMERZ_SANDBOX', true),
            'sandbox_url' => 'https://sandbox.sslcommerz.com',
            'live_url' => 'https://securepay.sslcommerz.com',
        ],
        'bkash' => [
            'app_key' => env('BKASH_APP_KEY', '4f6o0cjiki2rfm34kfdadl1eqq'),
            'app_secret' => env('BKASH_APP_SECRET', '2is7hdktrekvrbljjh44ll3d9l1dtjo4pasmjvs5vl5qr3fug4b'),
            'username' => env('BKASH_USERNAME', 'sandboxTokenizedUser02'),
            'password' => env('BKASH_PASSWORD', 'sandboxTokenizedUser02@12345'),
            'sandbox' => (bool) env('BKASH_SANDBOX', true),
            'sandbox_url' => 'https://tokenized.sandbox.bka.sh/v1.2.0-beta',
            'live_url' => 'https://tokenized.pay.bka.sh/v1.2.0-beta',
        ],
    ],
];
