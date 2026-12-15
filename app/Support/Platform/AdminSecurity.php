<?php

declare(strict_types=1);

namespace App\Support\Platform;

use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\Session\Session;
use Symfony\Component\HttpFoundation\IpUtils;

/**
 * Admin console access rules (docs/01-product-plan-v2.md §6.1), used by EnsureAdminSecurity and the
 * MarkAdminTwoFactorPassed listener. Session state:
 *  - `admin.two_factor_passed` = user id that passed a 2FA challenge / passkey in this login;
 *  - `admin.session` = ['user' => id, 'started_at' => unix ts] of the first /admin page in the session.
 */
final class AdminSecurity
{
    public const string TWO_FACTOR_KEY = 'admin.two_factor_passed';

    public const string SESSION_KEY = 'admin.session';

    public static function requiresTwoFactor(): bool
    {
        return (bool) config('admin.require_2fa', true);
    }

    public static function sessionSeconds(): int
    {
        return (int) round(max(0.0, (float) config('admin.session_hours', 8)) * 3600);
    }

    /**
     * @return list<string>
     */
    public static function allowlist(): array
    {
        $list = config('admin.ip_allowlist', []);

        if (is_string($list)) {
            $list = explode(',', $list);
        }

        return array_values(array_filter(array_map(trim(...), array_map(strval(...), (array) $list)), fn (string $ip): bool => $ip !== ''));
    }

    /** An empty allowlist allows every IP. */
    public static function ipAllowed(?string $ip): bool
    {
        $list = self::allowlist();

        if ($list === []) {
            return true;
        }

        return $ip !== null && $ip !== '' && IpUtils::checkIp($ip, $list);
    }

    public static function hasTwoFactor(User $user): bool
    {
        return (bool) $user->hasEnabledTwoFactorAuthentication();
    }

    public static function markTwoFactorPassed(Session $session, User $user): void
    {
        $session->put(self::TWO_FACTOR_KEY, (string) $user->getKey());
    }

    public static function passedTwoFactor(Session $session, User $user): bool
    {
        return $session->get(self::TWO_FACTOR_KEY) === (string) $user->getKey();
    }

    /** When this admin session started (stamped on the first /admin page); null before that. */
    public static function startedAt(Session $session, User $user): ?CarbonImmutable
    {
        $data = $session->get(self::SESSION_KEY);

        if (! is_array($data) || ($data['user'] ?? null) !== (string) $user->getKey() || ! is_numeric($data['started_at'] ?? null)) {
            return null;
        }

        return CarbonImmutable::createFromTimestamp((int) $data['started_at']);
    }

    public static function start(Session $session, User $user): CarbonImmutable
    {
        $now = CarbonImmutable::now();
        $session->put(self::SESSION_KEY, ['user' => (string) $user->getKey(), 'started_at' => $now->getTimestamp()]);

        return $now;
    }

    /** PRODUCTION / STAGING / LOCAL, from APP_ENV. */
    public static function environment(): string
    {
        return match ((string) config('app.env')) {
            'production', 'prod' => 'production',
            'staging', 'stage' => 'staging',
            default => 'local',
        };
    }
}
