/**
 * Locale-aware formatting. Digits follow the UI language (CONVENTIONS §5):
 *   bn → ০-৯   ৳১,২৫,০০০ · ৩:১২ PM · ১০ ডিসেম্বর ২০২৬
 *   en → 0-9   ৳1,25,000 · 3:12 PM · 10 Dec 2026
 *
 * - Grouping is the South Asian lakh/crore system in both languages.
 * - Bangla time keeps Latin AM/PM (founder decision): "৩:১২ PM".
 * - Money is integer POISHA (`*_minor` fields). 1 BDT = 100 poisha.
 * - Technical IDs (order numbers, SKUs, phone numbers in mono, error codes) must NOT go through
 *   these helpers; they stay Latin.
 *
 * Every function takes an optional `locale`; when omitted it uses the current UI locale
 * (`getLocale()`, kept in sync by the i18n module). Times use the workspace timezone
 * (`setTimeZone`, default Asia/Dhaka). Pure functions: safe in tests and outside React.
 */
import { getLocale } from '@/i18n/locale-store';
import type { Locale } from '@/i18n/locale-store';

export type { Locale };
type DateInput = Date | string | number;

export const DEFAULT_TIME_ZONE = 'Asia/Dhaka';
let currentTimeZone = DEFAULT_TIME_ZONE;

/** Set by AppLayout from the shared `workspace.timezone` prop. */
export function setTimeZone(timeZone: string | null | undefined): void {
    currentTimeZone = timeZone || DEFAULT_TIME_ZONE;
}

export function getTimeZone(): string {
    return currentTimeZone;
}

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'] as const;

/** ASCII digits → Bangla digits. Other characters are untouched. */
export function toBanglaDigits(input: string | number): string {
    return String(input).replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)]);
}

/** Bangla digits → ASCII digits (for parsing user input such as "০১৭১২৩৪৫৬৭৮"). */
export function toLatinDigits(input: string | number): string {
    return String(input).replace(/[০-৯]/g, (d) =>
        String(d.charCodeAt(0) - 0x09e6),
    );
}

/** Localises the digits of an already formatted string. */
export function localizeDigits(
    input: string | number,
    locale: Locale = getLocale(),
): string {
    return locale === 'bn' ? toBanglaDigits(input) : toLatinDigits(input);
}

/** 125000 → "১,২৫,০০০" (bn) / "1,25,000" (en). */
export function formatNumber(
    value: number,
    locale: Locale = getLocale(),
    options: {
        maximumFractionDigits?: number;
        minimumFractionDigits?: number;
    } = {},
): string {
    const formatted = new Intl.NumberFormat('en-IN', {
        maximumFractionDigits: options.maximumFractionDigits ?? 2,
        minimumFractionDigits: options.minimumFractionDigits,
    }).format(value);

    return localizeDigits(formatted, locale);
}

/** Compact counts from 10k: "12.5K" / "১২.৫K". Below 10k uses formatNumber. */
export function formatCompact(
    value: number,
    locale: Locale = getLocale(),
): string {
    if (Math.abs(value) < 10_000) {
        return formatNumber(value, locale, { maximumFractionDigits: 0 });
    }

    const s = new Intl.NumberFormat('en-US', {
        notation: 'compact',
        maximumFractionDigits: 1,
    }).format(value);

    return localizeDigits(s, locale);
}

/** 87.3 → "৮৭.৩%"; with `ratio: true`, 0.873 → "৮৭.৩%". */
export function formatPercent(
    value: number,
    locale: Locale = getLocale(),
    { ratio = false }: { ratio?: boolean } = {},
): string {
    const pct = ratio ? value * 100 : value;

    return `${formatNumber(Math.round(pct * 10) / 10, locale, { maximumFractionDigits: 1 })}%`;
}

/**
 * Poisha → "৳১,২৫,০০০" (bn) / "৳1,25,000" (en). Fractions only when non-zero ("৳১,২৫০.৫০").
 * `symbol: false` drops the ৳.
 */
export function formatBDT(
    minor: number,
    locale: Locale = getLocale(),
    options: { symbol?: boolean } = {},
): string {
    const negative = minor < 0;
    const abs = Math.abs(Math.round(minor));
    const hasFraction = abs % 100 !== 0;
    const formatted = new Intl.NumberFormat('en-IN', {
        minimumFractionDigits: hasFraction ? 2 : 0,
        maximumFractionDigits: 2,
    }).format(abs / 100);
    const symbol = options.symbol === false ? '' : '৳';

    return `${negative ? '-' : ''}${symbol}${localizeDigits(formatted, locale)}`;
}

/**
 * Taka text → poisha. Accepts Bangla digits, commas, spaces, "৳", "tk", "taka", "bdt", "টাকা".
 * "৳১,২৫০.৫০" → 125050. Returns null when the input is not a valid amount.
 */
export function parseTakaToMinor(input: string | number): number | null {
    if (typeof input === 'number') {
        return Number.isFinite(input) ? Math.round(input * 100) : null;
    }

    const cleaned = toLatinDigits(input)
        .replace(/৳|tk\.?|taka|bdt|টাকা/gi, '')
        .replace(/[,\s]/g, '');

    if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) {
        return null;
    }

    return Math.round(Number(cleaned) * 100);
}

function partsInZone(date: Date, timeZone: string) {
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
    }).formatToParts(date);
    const get = (type: Intl.DateTimeFormatPartTypes) =>
        parts.find((p) => p.type === type)?.value ?? '';

    return {
        year: Number(get('year')),
        month: Number(get('month')),
        day: Number(get('day')),
        hour: get('hour'),
        minute: get('minute'),
        dayPeriod: get('dayPeriod').toUpperCase(),
    };
}

/** "৩:১২ PM" (bn) / "3:12 PM" (en) in the workspace timezone. */
export function formatTime(
    input: DateInput,
    locale: Locale = getLocale(),
    timeZone: string = currentTimeZone,
): string {
    const p = partsInZone(new Date(input), timeZone);

    return `${localizeDigits(`${p.hour}:${p.minute}`, locale)} ${p.dayPeriod}`;
}

export const BN_MONTHS = [
    'জানুয়ারি',
    'ফেব্রুয়ারি',
    'মার্চ',
    'এপ্রিল',
    'মে',
    'জুন',
    'জুলাই',
    'আগস্ট',
    'সেপ্টেম্বর',
    'অক্টোবর',
    'নভেম্বর',
    'ডিসেম্বর',
] as const;
export const EN_MONTHS = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
] as const;

/** "১০ ডিসেম্বর ২০২৬" (bn) / "10 Dec 2026" (en). `withYear: false` drops the year. */
export function formatDate(
    input: DateInput,
    locale: Locale = getLocale(),
    {
        withYear = true,
        timeZone = currentTimeZone,
    }: { withYear?: boolean; timeZone?: string } = {},
): string {
    const p = partsInZone(new Date(input), timeZone);
    const month = (locale === 'bn' ? BN_MONTHS : EN_MONTHS)[p.month - 1];
    const text = withYear ? `${p.day} ${month} ${p.year}` : `${p.day} ${month}`;

    return localizeDigits(text, locale);
}

/** "১০ ডিসেম্বর, ৩:১২ PM" / "10 Dec, 3:12 PM". */
export function formatDateTime(
    input: DateInput,
    locale: Locale = getLocale(),
    timeZone: string = currentTimeZone,
): string {
    return `${formatDate(input, locale, { withYear: false, timeZone })}, ${formatTime(input, locale, timeZone)}`;
}

/** Short durations: "২ মি" / "2m", "১ ঘ ৫ মি" / "1h 5m", "৩ দিন" / "3d". */
export function formatDuration(
    ms: number,
    locale: Locale = getLocale(),
    options: { withSeconds?: boolean } = {},
): string {
    const total = Math.max(0, Math.floor(ms / 1000));
    const days = Math.floor(total / 86_400);
    const hours = Math.floor((total % 86_400) / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = total % 60;
    const u =
        locale === 'bn'
            ? { d: ' দিন', h: ' ঘ', m: ' মি', s: ' সে' }
            : { d: 'd', h: 'h', m: 'm', s: 's' };
    const parts: string[] = [];

    if (days) {
        parts.push(`${days}${u.d}`);
    }

    if (hours) {
        parts.push(`${hours}${u.h}`);
    }

    if (minutes && !days) {
        parts.push(`${minutes}${u.m}`);
    }

    if (!days && !hours && (options.withSeconds || parts.length === 0)) {
        parts.push(`${seconds}${u.s}`);
    }

    return localizeDigits(parts.slice(0, 2).join(' '), locale);
}

function dayKey(d: Date, timeZone: string): string {
    return new Intl.DateTimeFormat('en-CA', { timeZone }).format(d);
}

/**
 * Relative label: "এইমাত্র" / "just now", "৫ মি আগে" / "5m ago", today's time,
 * "গতকাল" / "Yesterday", otherwise the date (year only when it differs).
 */
export function formatRelative(
    input: DateInput,
    locale: Locale = getLocale(),
    now: Date = new Date(),
): string {
    const date = new Date(input);
    const diff = now.getTime() - date.getTime();

    if (diff < 45_000) {
        return locale === 'bn' ? 'এইমাত্র' : 'just now';
    }

    if (diff < 3_600_000) {
        const d = formatDuration(diff, locale);

        return locale === 'bn' ? `${d} আগে` : `${d} ago`;
    }

    if (dayKey(date, currentTimeZone) === dayKey(now, currentTimeZone)) {
        return formatTime(date, locale);
    }

    if (
        dayKey(date, currentTimeZone) ===
        dayKey(new Date(now.getTime() - 86_400_000), currentTimeZone)
    ) {
        return locale === 'bn' ? 'গতকাল' : 'Yesterday';
    }

    const sameYear =
        dayKey(date, currentTimeZone).slice(0, 4) ===
        dayKey(now, currentTimeZone).slice(0, 4);

    return formatDate(date, locale, { withYear: !sameYear });
}

/** Compact relative time for lists: "এইমাত্র", "৫ মি", "২ ঘ", "৩ দিন" / "now", "5m", "2h", "3d". */
export function formatRelativeShort(
    input: DateInput,
    locale: Locale = getLocale(),
    now: Date = new Date(),
): string {
    const diffSec = Math.max(
        0,
        Math.round((now.getTime() - new Date(input).getTime()) / 1000),
    );

    if (diffSec < 45) {
        return locale === 'bn' ? 'এইমাত্র' : 'now';
    }

    const min = Math.round(diffSec / 60);

    if (min < 60) {
        return locale === 'bn' ? `${toBanglaDigits(min)} মি` : `${min}m`;
    }

    const hr = Math.round(min / 60);

    if (hr < 24) {
        return locale === 'bn' ? `${toBanglaDigits(hr)} ঘ` : `${hr}h`;
    }

    const days = Math.round(hr / 24);

    if (days < 7) {
        return locale === 'bn' ? `${toBanglaDigits(days)} দিন` : `${days}d`;
    }

    return formatDate(input, locale, { withYear: false });
}

/** Remaining time of a window as "২৩:৪১" / "23:41" (h:mm). Null when expired. */
export function formatCountdown(
    expiresAt: DateInput,
    locale: Locale = getLocale(),
    now: Date = new Date(),
): string | null {
    const ms = new Date(expiresAt).getTime() - now.getTime();

    if (ms <= 0) {
        return null;
    }

    const totalMin = Math.floor(ms / 60000);

    return localizeDigits(
        `${Math.floor(totalMin / 60)}:${String(totalMin % 60).padStart(2, '0')}`,
        locale,
    );
}

/** Hour of day (0–23) in the workspace timezone, for greetings. */
export function localHour(input: DateInput = new Date()): number {
    const h = new Intl.DateTimeFormat('en-US', {
        timeZone: currentTimeZone,
        hour: 'numeric',
        hourCycle: 'h23',
    }).format(new Date(input));

    return Number(h) % 24;
}

/** Seconds as a "mm:ss" clock: 45 → "০০:৪৫" (bn) / "00:45" (en). Used by resend timers. */
export function formatClock(
    totalSeconds: number,
    locale: Locale = getLocale(),
): string {
    const s = Math.max(0, Math.floor(totalSeconds));
    const mm = String(Math.floor(s / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');

    return localizeDigits(`${mm}:${ss}`, locale);
}
