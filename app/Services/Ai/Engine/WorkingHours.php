<?php

declare(strict_types=1);

namespace App\Services\Ai\Engine;

use Carbon\CarbonImmutable;

/**
 * Working hours (`ai_settings.working_hours`): {enabled, days: {sat: {open, start: "10:00", end: "22:00"}, ...},
 * away_mode: ai_continues | away_message, away_message}. Times are Asia/Dhaka.
 */
final class WorkingHours
{
    public const DAYS = ['sat', 'sun', 'mon', 'tue', 'wed', 'thu', 'fri'];

    /**
     * @return array<string, mixed>
     */
    public static function defaults(): array
    {
        $days = [];
        foreach (self::DAYS as $d) {
            $days[$d] = ['open' => $d !== 'fri', 'start' => '10:00', 'end' => '22:00'];
        }

        return ['enabled' => false, 'days' => $days, 'away_mode' => 'ai_continues', 'away_message' => null];
    }

    /**
     * @param  array<string, mixed>|null  $raw
     * @return array<string, mixed>
     */
    public static function normalize(?array $raw): array
    {
        $d = self::defaults();
        $raw ??= [];
        $out = [
            'enabled' => (bool) ($raw['enabled'] ?? $d['enabled']),
            'days' => [],
            'away_mode' => in_array($raw['away_mode'] ?? null, ['ai_continues', 'away_message'], true) ? $raw['away_mode'] : 'ai_continues',
            'away_message' => filled($raw['away_message'] ?? null) ? (string) $raw['away_message'] : null,
        ];
        foreach (self::DAYS as $day) {
            $r = (array) ($raw['days'][$day] ?? []);
            $out['days'][$day] = [
                'open' => (bool) ($r['open'] ?? $d['days'][$day]['open']),
                'start' => self::time($r['start'] ?? null) ?? $d['days'][$day]['start'],
                'end' => self::time($r['end'] ?? null) ?? $d['days'][$day]['end'],
            ];
        }

        return $out;
    }

    /**
     * @param  array<string, mixed>  $hours
     */
    public static function isOpen(array $hours, CarbonImmutable $now): bool
    {
        $h = self::normalize($hours);
        if (! $h['enabled']) {
            return true;
        }
        $local = $now->setTimezone('Asia/Dhaka');
        $day = strtolower(substr($local->englishDayOfWeek, 0, 3));
        $cfg = $h['days'][$day] ?? null;
        if (! $cfg || ! $cfg['open']) {
            return false;
        }
        $hm = $local->format('H:i');

        return $cfg['start'] <= $cfg['end']
            ? $hm >= $cfg['start'] && $hm < $cfg['end']
            : $hm >= $cfg['start'] || $hm < $cfg['end']; // overnight
    }

    private static function time(mixed $v): ?string
    {
        return is_string($v) && preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $v) === 1 ? $v : null;
    }
}
