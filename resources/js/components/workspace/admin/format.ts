/**
 * Admin console formatting (English-only UI, Latin digits, lakh grouping like Figma 19).
 */
import {
    formatBDT,
    formatCompact,
    formatDate,
    formatNumber,
    formatRelative,
    formatTime,
} from '@/lib/format';

export const num = (n: number, digits = 0) =>
    formatNumber(n, 'en', { maximumFractionDigits: digits });
export const compact = (n: number) => formatCompact(n, 'en');
export const pct = (n: number | null | undefined, digits = 1) =>
    n === null || n === undefined
        ? '—'
        : `${formatNumber(n, 'en', { maximumFractionDigits: digits })}%`;

/** Micro-USD → "$1,843" (cents below $100, sub-cent precision below $0.10). */
export function usd(micros: number): string {
    const dollars = micros / 1_000_000;

    const abs = Math.abs(dollars);
    const digits = abs === 0 || abs >= 100 ? 0 : abs < 0.1 ? 4 : 2;

    return `$${formatNumber(dollars, 'en', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

/** Micro-USD → "৳3,912" at the configured FX rate. */
export function bdtFromUsd(micros: number, fx: number): string {
    const taka = (micros / 1_000_000) * fx;

    // Whole taka for totals; paisa only for small amounts (cost per reply).
    return formatBDT(
        Math.abs(taka) < 100 ? Math.round(taka * 100) : Math.round(taka) * 100,
        'en',
    );
}

export const relative = (iso: string | null | undefined) =>
    iso ? formatRelative(iso, 'en') : '—';
export const date = (iso: string | null | undefined, withYear = true) =>
    iso ? formatDate(iso, 'en', { withYear }) : '—';
export const time = (iso: string | null | undefined) =>
    iso ? formatTime(iso, 'en') : '—';

/** "14:02:19" in the platform timezone (audit/impersonation rows). */
export function clock(iso: string): string {
    return new Intl.DateTimeFormat('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
        timeZone: 'Asia/Dhaka',
    }).format(new Date(iso));
}

export const CHANNEL_NAMES: Record<string, string> = {
    messenger: 'Messenger',
    instagram: 'Instagram',
    whatsapp: 'WhatsApp',
    fb_comments: 'FB comments',
    tiktok: 'TikTok',
    meta_page: 'Messenger',
    meta_instagram: 'Instagram',
    meta_whatsapp: 'WhatsApp',
};

export const PROVIDER_NAMES: Record<string, string> = {
    openai: 'OpenAI',
    anthropic: 'Anthropic',
    gemini: 'Gemini',
    xai: 'xAI Grok',
};

export const PLAN_NAMES: Record<string, string> = {
    pilot: 'Pilot',
    free: 'Free',
    starter: 'Starter',
    growth: 'Growth',
    pro: 'Pro',
};

export const planName = (plan: string) =>
    PLAN_NAMES[plan] ?? plan.charAt(0).toUpperCase() + plan.slice(1);

/** Webhook provider → ChannelIcon kind. */
export const providerChannel = (provider: string) =>
    provider === 'meta_instagram'
        ? 'instagram'
        : provider === 'meta_whatsapp'
          ? 'whatsapp'
          : 'messenger';
