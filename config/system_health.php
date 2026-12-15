<?php

declare(strict_types=1);

/*
| Admin console · System health (/admin/system). Owned by the system-health module.
| Links are also read from config('admin_links.*') when that file exists (it wins).
*/

return [
    // Seconds a full health snapshot is cached (every check is time-limited on top of this).
    'cache_seconds' => 30,

    // Per-check time budgets.
    'timeouts' => [
        'socket_seconds' => 0.5, // TCP reachability probes (Redis, Reverb)
        'http_seconds' => 1, // SSR /health
        'statement_ms' => 1500, // Postgres statement_timeout for aggregate queries
    ],

    'queues' => ['webhooks', 'ai', 'outbound', 'media', 'default'],

    // Thresholds: [degraded, broken].
    'thresholds' => [
        'db_latency_ms' => [100, 1000],
        'db_connections_pct' => [80, 95],
        'redis_memory_pct' => [80, 95],
        'queue_wait_seconds' => [30, 300],
        'queue_depth' => [1000, 10000],
        'scheduler_age_seconds' => [150, 600],
        'error_rate_pct' => [5, 25],
        'ai_reply_p95_ms' => [6000, 15000],
        'stt_p95_ms' => [5000, 15000],
        'webhook_lag_seconds' => [60, 300],
    ],

    'links' => [
        'grafana' => env('GRAFANA_URL'),
        'sentry' => env('SENTRY_URL'),
        'horizon' => '/horizon',
        'runbooks' => env('RUNBOOKS_URL'),
        'status_page' => env('STATUS_PAGE_URL', 'https://status.ecomaichat.com.bd'),
    ],
];
