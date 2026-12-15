<?php

declare(strict_types=1);

namespace App\Services\Platform;

use App\Models\PlatformIncident;
use Illuminate\Support\Facades\Cache;
use Throwable;

/**
 * The active platform incident (Admin → System health → Declare incident).
 *
 *     Incident::current();          // ?PlatformIncident (cached 30 s, flushed on every change)
 *     Incident::banner('bn');       // tenant banner payload or null (only when show_banner is on)
 *
 * Tenant wiring (shared Inertia prop + banner in the app layout) is done by core: see the
 * System health report / integration requests.
 */
final class Incident
{
    public const string CACHE_KEY = 'platform:incident:current';

    private const int TTL = 30;

    public static function current(): ?PlatformIncident
    {
        try {
            /** @var array<string, mixed>|false $attributes */
            $attributes = Cache::remember(self::CACHE_KEY, self::TTL, fn (): array|false => self::query()?->getAttributes() ?? false);
        } catch (Throwable) {
            return self::query();
        }

        if ($attributes === false) {
            return null;
        }

        return (new PlatformIncident)->newFromBuilder($attributes);
    }

    /**
     * Banner payload for tenants (EN + BN message), or null when there is no active incident or the
     * banner toggle is off.
     *
     * @return array{id: string, code: string, severity: string, title: string, message: string, message_en: string, message_bn: string, started_at: string}|null
     */
    public static function banner(?string $locale = null): ?array
    {
        $incident = self::current();
        if ($incident === null || ! $incident->show_banner) {
            return null;
        }

        $locale ??= app()->getLocale();

        return [
            'id' => $incident->id,
            'code' => $incident->code(),
            'severity' => $incident->severity->value,
            'title' => $incident->title,
            'message' => $locale === 'bn' ? $incident->message_bn : $incident->message_en,
            'message_en' => $incident->message_en,
            'message_bn' => $incident->message_bn,
            'started_at' => $incident->started_at->toIso8601String(),
        ];
    }

    public static function flush(): void
    {
        try {
            Cache::forget(self::CACHE_KEY);
        } catch (Throwable) {
            // Cache unavailable: entries expire on their own.
        }
    }

    private static function query(): ?PlatformIncident
    {
        return PlatformIncident::query()->active()->latest('started_at')->first();
    }
}
