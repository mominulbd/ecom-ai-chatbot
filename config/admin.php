<?php

declare(strict_types=1);

/*
|--------------------------------------------------------------------------
| Admin console access security (docs/01-product-plan-v2.md §6.1)
|--------------------------------------------------------------------------
|
| Enforced by App\Http\Middleware\EnsureAdminSecurity on every /admin route.
|
*/

return [

    // Every platform admin must have confirmed 2FA (Fortify) and must have passed a 2FA challenge (or a passkey)
    // in the current login. Turn off only on a local machine (ADMIN_REQUIRE_2FA=false).
    'require_2fa' => (bool) env('ADMIN_REQUIRE_2FA', true),

    // Admin session length, counted from the first /admin page in the session. After that the admin signs in again.
    'session_hours' => (float) env('ADMIN_SESSION_HOURS', 8),

    // Optional allowlist of IPs / CIDR ranges (comma-separated, e.g. "103.112.54.18,10.8.0.0/16").
    // Empty = every IP may open the console.
    'ip_allowlist' => array_values(array_filter(array_map(
        'trim',
        explode(',', (string) env('ADMIN_IP_ALLOWLIST', '')),
    ), static fn (string $ip): bool => $ip !== '')),

];
