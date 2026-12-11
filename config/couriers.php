<?php

declare(strict_types=1);

/*
| Couriers domain configuration (base URLs, sandbox switches, risk-check cache).
| Sources for every endpoint: docs/research/12-courier-apis.md.
*/
return [
    // Use courier sandboxes (Pathao / RedX / CarryBee) instead of production.
    'sandbox' => (bool) env('COURIERS_SANDBOX', false),

    'http_timeout' => (int) env('COURIERS_HTTP_TIMEOUT', 15),

    'steadfast' => [
        'base_url' => env('STEADFAST_BASE_URL', 'https://portal.packzy.com/api/v1'),
    ],

    'pathao' => [
        'base_url' => env('PATHAO_BASE_URL', 'https://api-hermes.pathao.com'),
        'sandbox_url' => 'https://courier-api-sandbox.pathao.com',
        // Echoed back on the webhook integration handshake (Pathao merchant panel → Webhook).
        'webhook_integration_secret' => env('PATHAO_WEBHOOK_INTEGRATION_SECRET', 'f3992ecc-59da-4cbe-a049-a13da2018d51'),
    ],

    'redx' => [
        'base_url' => env('REDX_BASE_URL', 'https://openapi.redx.com.bd/v1.0.0-beta'),
        'sandbox_url' => 'https://sandbox.redx.com.bd/v1.0.0-beta',
    ],

    'carrybee' => [
        'base_url' => env('CARRYBEE_BASE_URL', 'https://developers.carrybee.com'),
        'sandbox_url' => env('CARRYBEE_SANDBOX_URL', 'https://stage-sandbox.carrybee.com'),
        'webhook_integration_header' => env('CARRYBEE_WEBHOOK_INTEGRATION_HEADER', '40489fe0-9386-4fc9-8e92-2b2fcb9d451c'),
    ],

    'bdcourier' => [
        'base_url' => env('BDCOURIER_BASE_URL', 'https://api.bdcourier.com'),
        // Platform-level key (used when a workspace has not connected its own BDCourier key).
        'api_key' => env('BDCOURIER_API_KEY'),
        'cache_hours' => (int) env('BDCOURIER_CACHE_HOURS', 24),
    ],
];
