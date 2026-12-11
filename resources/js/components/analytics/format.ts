import { t } from '@/i18n';
import type { Locale } from '@/lib/format';
import {
    formatBDT,
    formatNumber,
    formatPercent,
    localizeDigits,
} from '@/lib/format';
import type { Kpi } from './types';

/** Number helpers for analytics; every output follows the UI language's digits (bn → ১২৩). */

export const BN_MONTHS_SHORT = [
    'জানু',
    'ফেব্রু',
    'মার্চ',
    'এপ্রি',
    'মে',
    'জুন',
    'জুলা',
    'আগ',
    'সেপ্টে',
    'অক্টো',
    'নভে',
    'ডিসে',
];
export const EN_MONTHS_SHORT = [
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
];

/** "2026-11-11" → "১১ নভে" / "11 Nov" (a calendar day, no timezone shift). */
export function shortDay(
    ymd: string,
    locale: Locale,
    withYear = false,
): string {
    const [y, m, d] = ymd.split('-').map(Number);
    const month = (locale === 'bn' ? BN_MONTHS_SHORT : EN_MONTHS_SHORT)[m - 1];

    return localizeDigits(
        withYear ? `${d} ${month} ${y}` : `${d} ${month}`,
        locale,
    );
}

/** "2026-11-11".."2026-11-17" → "১১–১৭ নভে"; across months "২৫ নভে–১ ডিসে". */
export function dayRange(from: string, to: string, locale: Locale): string {
    if (from === to) {
        return shortDay(from, locale);
    }

    if (from.slice(0, 7) === to.slice(0, 7)) {
        return localizeDigits(
            `${Number(from.slice(8))}–${shortDay(to, locale)}`,
            locale,
        );
    }

    return `${shortDay(from, locale)}–${shortDay(to, locale)}`;
}

export function fmtCount(n: number | null | undefined, locale: Locale): string {
    return n === null || n === undefined
        ? '—'
        : formatNumber(n, locale, { maximumFractionDigits: 1 });
}

export function fmtPct(n: number | null | undefined, locale: Locale): string {
    return n === null || n === undefined ? '—' : formatPercent(n, locale);
}

export function fmtMoney(
    minor: number | null | undefined,
    locale: Locale,
): string {
    if (minor === null || minor === undefined) {
        return '—';
    }

    // Whole taka unless the amount is below ৳10 (cost per reply).
    return formatBDT(
        Math.abs(minor) >= 1000
            ? Math.round(minor / 100) * 100
            : Math.round(minor),
        locale,
    );
}

/** 41 → "৪১ সে", 200 → "৩ মি ২০ সে", 1080 → "১৮ মি", 3900 → "১ ঘ ৫ মি". */
export function fmtSeconds(
    s: number | null | undefined,
    locale: Locale,
): string {
    if (s === null || s === undefined) {
        return '—';
    }

    const sec = Math.round(Math.abs(s));

    if (sec < 60) {
        return t('analytics.units.sec', { n: sec });
    }

    if (sec < 3600) {
        const m = Math.floor(sec / 60);
        const r = sec % 60;

        return r && m < 10
            ? t('analytics.units.min_sec', {
                  m,
                  s: localizeDigits(String(r).padStart(2, '0'), locale),
              })
            : t('analytics.units.min', { n: m });
    }

    const h = Math.floor(sec / 3600);
    const m = Math.round((sec % 3600) / 60);

    return m
        ? `${t('analytics.units.hour', { n: h })} ${t('analytics.units.min', { n: m })}`
        : t('analytics.units.hour', { n: h });
}

export function fmtKpiValue(k: Kpi, locale: Locale): string {
    if (k.value === null) {
        return '—';
    }

    switch (k.unit) {
        case 'percent':
            return fmtPct(k.value, locale);
        case 'minor':
            return fmtMoney(k.value, locale);
        case 'seconds':
            return fmtSeconds(k.value, locale);
        case 'rating':
            return t('analytics.units.of_five', {
                n: localizeDigits(k.value.toFixed(1), locale),
            });
        case 'decimal':
            return formatNumber(k.value, locale, { maximumFractionDigits: 1 });
        default:
            return formatNumber(k.value, locale);
    }
}

const sign = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '');

export function fmtKpiDelta(k: Kpi, locale: Locale): string | undefined {
    if (k.delta === null || k.delta === undefined) {
        return undefined;
    }

    const d = k.delta;
    const abs = Math.abs(d);

    if (k.delta_kind === 'pct') {
        return `${sign(d)}${formatPercent(abs, locale)}`;
    }

    if (k.delta_kind === 'pts') {
        return `${sign(d)}${t('analytics.units.pts', { n: localizeDigits(String(Math.round(abs * 10) / 10), locale) })}`;
    }

    switch (k.unit) {
        case 'seconds':
            return `${sign(d)}${fmtSeconds(abs, locale)}`;
        case 'minor':
            return `${sign(d)}${fmtMoney(abs, locale)}`;
        case 'rating':
        case 'decimal':
            return `${sign(d)}${localizeDigits(abs.toFixed(1), locale)}`;
        default:
            return `${sign(d)}${formatNumber(abs, locale)}`;
    }
}

export function kpiTrend(k: Kpi): 'up' | 'down' | 'neutral' {
    if (k.meta?.neutral || !k.delta) {
        return 'neutral';
    }

    return k.delta > 0 ? 'up' : 'down';
}

/** Two-digit clock hour: 9 → "০৯:০০". */
export function clockHour(h: number, locale: Locale): string {
    return localizeDigits(`${String(h).padStart(2, '0')}:00`, locale);
}

/** A one-hour slot in words: bn "রাত ১০–১১টা", en "10–11 PM". `span` widens it (e.g. 2 → "রাত ৯–১১টা"). */
export function hourSlot(h: number, locale: Locale, span = 1): string {
    const end = (h + span) % 24;
    const twelve = (x: number) => (x % 12 === 0 ? 12 : x % 12);

    if (locale === 'bn') {
        const part =
            h < 4
                ? 'রাত'
                : h < 6
                  ? 'ভোর'
                  : h < 12
                    ? 'সকাল'
                    : h < 15
                      ? 'দুপুর'
                      : h < 18
                        ? 'বিকাল'
                        : h < 20
                          ? 'সন্ধ্যা'
                          : 'রাত';

        return localizeDigits(`${part} ${twelve(h)}–${twelve(end)}টা`, locale);
    }

    return `${twelve(h)}–${twelve(end)} ${end < 12 || end === 24 ? 'AM' : 'PM'}`;
}

export function weekdayName(iso: number, long = false): string {
    return t(`analytics.${long ? 'weekdays_long' : 'weekdays'}.${iso}`);
}

export function channelLabel(c: string, long = false): string {
    if (long && (c === 'fb_comments' || c === 'tiktok')) {
        return t(
            `analytics.channels.${c === 'tiktok' ? 'tiktok_comments' : 'fb_comments_long'}`,
        );
    }

    return t(`analytics.channels.${c}`);
}

/** Map analytics channel keys onto the UI kit's ChannelLogo marks. */
export function channelMark(
    c: string,
): 'messenger' | 'facebook' | 'instagram' | 'whatsapp' | 'tiktok' {
    return c === 'fb_comments'
        ? 'facebook'
        : (c as 'messenger' | 'instagram' | 'whatsapp' | 'tiktok');
}

/** Chart fill per channel: the Figma channel/* tokens. */
export function channelColor(c: string): string {
    return (
        {
            messenger: 'var(--channel-messenger)',
            fb_comments: 'var(--channel-facebook)',
            instagram: 'var(--channel-instagram)',
            whatsapp: 'var(--channel-whatsapp)',
            tiktok: 'var(--channel-tiktok)',
        }[c] ?? 'var(--text-tertiary)'
    );
}
