<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Settings;

use App\Models\Workspace;

/**
 * Typed access to the workspace-level preferences stored in `workspaces.settings` (jsonb).
 *
 *   profile.*  business profile details that have no column (district, address, registration numbers…)
 *   region.*   language & region (digits, time/date format, currency display, week start, weekend, AI reply languages)
 */
final class WorkspacePreferences
{
    public const array DIGITS = ['auto', 'bn', 'latin'];

    public const array TIME_FORMATS = ['12h', '24h'];

    public const array DATE_FORMATS = ['d_mmm_yyyy', 'd_mmmm_yyyy', 'dd_mm_yyyy', 'yyyy_mm_dd'];

    public const array CURRENCY_DISPLAYS = ['symbol', 'code'];

    public const array WEEK_STARTS = ['saturday', 'sunday', 'monday'];

    public const array WEEKENDS = ['none', 'friday', 'saturday', 'sunday'];

    public const array AI_LANGUAGES = ['bn', 'banglish', 'en'];

    public const array BUSINESS_TYPES = [
        'fashion', 'cosmetics', 'electronics', 'food', 'grocery', 'home_decor', 'health', 'kids', 'books',
        'gadgets_accessories', 'jewelry', 'other',
    ];

    /** Supported time zones (Bangladesh-first product; a few diaspora zones for owners abroad). */
    public const array TIMEZONES = ['Asia/Dhaka', 'Asia/Kolkata', 'Asia/Dubai', 'Asia/Riyadh', 'Asia/Kuala_Lumpur', 'Asia/Singapore', 'Europe/London', 'America/New_York'];

    public const array PROFILE_KEYS = ['district', 'address', 'postcode', 'facebook_page', 'whatsapp', 'email', 'dbid', 'trade_license', 'bin'];

    /**
     * @return array{digits: string, time_format: string, date_format: string, currency_display: string, week_start: string, weekend: string, ai_reply_languages: list<string>}
     */
    public static function defaults(): array
    {
        return [
            'digits' => 'auto',
            'time_format' => '12h',
            'date_format' => 'd_mmm_yyyy',
            'currency_display' => 'symbol',
            'week_start' => 'saturday',
            'weekend' => 'friday',
            'ai_reply_languages' => self::AI_LANGUAGES,
        ];
    }

    /**
     * @return array{digits: string, time_format: string, date_format: string, currency_display: string, week_start: string, weekend: string, ai_reply_languages: list<string>}
     */
    public static function region(Workspace $workspace): array
    {
        $stored = is_array($workspace->settings['region'] ?? null) ? $workspace->settings['region'] : [];

        /** @var array{digits: string, time_format: string, date_format: string, currency_display: string, week_start: string, weekend: string, ai_reply_languages: list<string>} */
        return array_replace(self::defaults(), array_intersect_key($stored, self::defaults()));
    }

    /**
     * @return array<string, string|null>
     */
    public static function profile(Workspace $workspace): array
    {
        $stored = is_array($workspace->settings['profile'] ?? null) ? $workspace->settings['profile'] : [];

        return array_map(
            static fn (string $key): ?string => isset($stored[$key]) && $stored[$key] !== '' ? (string) $stored[$key] : null,
            array_combine(self::PROFILE_KEYS, self::PROFILE_KEYS),
        );
    }
}
