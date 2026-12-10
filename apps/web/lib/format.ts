/**
 * Locale-aware formatting for the web app. Digits follow the UI language:
 *   bn → ০-৯ (৳১,২৫,০০০ · ৩:১২ PM · ১০ ডিসেম্বর ২০২৬)
 *   en → 0-9 (৳1,25,000 · 3:12 PM · 10 Dec 2026)
 *
 * Core helpers come from `@ecom/shared/format` (shared with API/worker, so emails, exports and UI agree).
 * This module adds UI-only helpers (compact numbers, durations, weekdays, relative labels).
 * Money is always integer POISHA (`*Minor` fields from the API).
 * Technical IDs (order numbers, SKUs, phone numbers shown in mono, codes) must NOT go through these helpers.
 */
import {
  formatBDT as sharedFormatBDT,
  formatDate as sharedFormatDate,
  formatDateTime as sharedFormatDateTime,
  formatNumber as sharedFormatNumber,
  formatPercent as sharedFormatPercent,
  formatRelativeShort,
  formatTime as sharedFormatTime,
  localizeDigits,
  parseTakaToMinor,
  toBanglaDigits,
  toLatinDigits,
} from "@ecom/shared/format";
import type { Locale } from "@/i18n/config";
import { TIME_ZONE } from "@/i18n/config";

export { formatRelativeShort, localizeDigits, parseTakaToMinor, toBanglaDigits, toLatinDigits };

type DateInput = Date | string | number;

export function formatNumber(value: number, locale: Locale, maximumFractionDigits = 2): string {
  return sharedFormatNumber(value, locale, { maximumFractionDigits });
}

/** Compact counts above 10k: 12.5K / ১২.৫K. */
export function formatCompact(value: number, locale: Locale): string {
  if (Math.abs(value) < 10_000) return formatNumber(value, locale, 0);
  const s = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 }).format(value);
  return localizeDigits(s, locale);
}

/** ৳ amount from poisha: 125000 → "৳১,২৫০" / "৳1,250". */
export function formatBDT(minor: number, locale: Locale, options: { symbol?: boolean } = {}): string {
  return sharedFormatBDT(minor, locale, options);
}

/** Percent from a 0..100 value (`ratio: true` for 0..1). */
export function formatPercent(value: number, locale: Locale, options: { ratio?: boolean } = {}): string {
  return sharedFormatPercent(value, locale, options);
}

/** "৩:১২ PM" (bn) / "3:12 PM" (en), Asia/Dhaka. AM/PM stays Latin — founder decision. */
export function formatTime(d: DateInput, locale: Locale): string {
  return sharedFormatTime(d, locale, TIME_ZONE);
}

/** "১০ ডিসেম্বর ২০২৬" / "10 Dec 2026". */
export function formatDate(d: DateInput, locale: Locale, options: { withYear?: boolean } = {}): string {
  return sharedFormatDate(d, locale, { withYear: options.withYear ?? true, timeZone: TIME_ZONE });
}

/** "১০ ডিসেম্বর, ৩:১২ PM" / "10 Dec, 3:12 PM". */
export function formatDateTime(d: DateInput, locale: Locale): string {
  return sharedFormatDateTime(d, locale, TIME_ZONE);
}

const BN_WEEKDAYS = ["রবিবার", "সোমবার", "মঙ্গলবার", "বুধবার", "বৃহস্পতিবার", "শুক্রবার", "শনিবার"] as const;
const EN_WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
const EN_WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

export function formatWeekday(d: DateInput, locale: Locale): string {
  const short = new Intl.DateTimeFormat("en-US", { timeZone: TIME_ZONE, weekday: "short" }).format(new Date(d));
  const idx = Math.max(0, EN_WEEKDAYS_SHORT.indexOf(short as (typeof EN_WEEKDAYS_SHORT)[number]));
  return (locale === "bn" ? BN_WEEKDAYS : EN_WEEKDAYS)[idx] ?? "";
}

/** Hour of day (0–23) in Asia/Dhaka — for greetings. */
export function dhakaHour(d: DateInput = new Date()): number {
  const h = new Intl.DateTimeFormat("en-US", { timeZone: TIME_ZONE, hour: "numeric", hourCycle: "h23" }).format(new Date(d));
  return Number(h) % 24;
}

/** Short durations: "২ মি" / "2m", "১ ঘ ৫ মি" / "1h 5m", "৩ দিন" / "3d", "২ মি ১৪ সে" / "2m 14s". */
export function formatDuration(ms: number, locale: Locale, options: { withSeconds?: boolean } = {}): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(total / 86_400);
  const hours = Math.floor((total % 86_400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const u = locale === "bn" ? { d: " দিন", h: " ঘ", m: " মি", s: " সে" } : { d: "d", h: "h", m: "m", s: "s" };
  const parts: string[] = [];
  if (days) parts.push(`${days}${u.d}`);
  if (hours) parts.push(`${hours}${u.h}`);
  if (minutes && !days) parts.push(`${minutes}${u.m}`);
  if (!days && !hours && (options.withSeconds || parts.length === 0)) parts.push(`${seconds}${u.s}`);
  return localizeDigits(parts.slice(0, 2).join(" "), locale);
}

/** Relative label for cards: "এইমাত্র" / "৫ মি আগে" / today's time / "গতকাল" / date. */
export function formatRelative(d: DateInput, locale: Locale, now: Date = new Date()): string {
  const date = new Date(d);
  const diff = now.getTime() - date.getTime();
  if (diff < 45_000) return locale === "bn" ? "এইমাত্র" : "just now";
  if (diff < 3_600_000) return locale === "bn" ? `${formatDuration(diff, locale)} আগে` : `${formatDuration(diff, locale)} ago`;
  const key = (x: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(x);
  if (key(date) === key(now)) return formatTime(date, locale);
  if (key(date) === key(new Date(now.getTime() - 86_400_000))) return locale === "bn" ? "গতকাল" : "Yesterday";
  const sameYear = key(date).slice(0, 4) === key(now).slice(0, 4);
  return formatDate(date, locale, { withYear: !sameYear });
}
