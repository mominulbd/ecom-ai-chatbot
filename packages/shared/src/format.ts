/**
 * Bangla/English formatting helpers. Pure and browser-safe (import via "@ecom/shared/format").
 *
 * Rules (product decision):
 * - Digits follow the UI language: bn -> ০-৯, en -> 0-9. Technical ids (order ids, SKUs, page ids) stay Latin:
 *   never pass them through these helpers.
 * - Number grouping uses the South Asian lakh/crore system in both languages (১,২৫,০০০ / 1,25,000).
 * - Time: "৩:১২ PM" in Bangla (Bangla digits, Latin AM/PM), "3:12 PM" in English. Timezone Asia/Dhaka.
 * - Money values are integer poisha (1 BDT = 100 poisha); the symbol is ৳.
 */

export type UiLocale = "bn" | "en";
export const DEFAULT_TIME_ZONE = "Asia/Dhaka";

const BN_DIGITS = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"] as const;

/** Converts ASCII digits to Bangla digits. Other characters are untouched. */
export function toBanglaDigits(input: string | number): string {
  return String(input).replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)]!);
}

/** Converts Bangla digits to ASCII digits (for parsing user input like "০১৭১২৩৪৫৬৭৮"). */
export function toLatinDigits(input: string): string {
  return input.replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6));
}

/** Localizes digits of an already formatted string according to the locale. */
export function localizeDigits(input: string | number, locale: UiLocale): string {
  return locale === "bn" ? toBanglaDigits(input) : toLatinDigits(String(input));
}

/** Formats a plain number with lakh grouping: 125000 -> "১,২৫,০০০" (bn) / "1,25,000" (en). */
export function formatNumber(value: number, locale: UiLocale, options: { maximumFractionDigits?: number } = {}): string {
  const formatted = new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: options.maximumFractionDigits ?? 2,
  }).format(value);
  return localizeDigits(formatted, locale);
}

/** Percent with up to one decimal: 0.873 -> "৮৭.৩%" when ratio=true, or 87.3 -> "৮৭.৩%". */
export function formatPercent(value: number, locale: UiLocale, { ratio = false }: { ratio?: boolean } = {}): string {
  const pct = ratio ? value * 100 : value;
  return `${formatNumber(Math.round(pct * 10) / 10, locale, { maximumFractionDigits: 1 })}%`;
}

/** Poisha -> taka number. */
export function minorToTaka(minor: number): number {
  return minor / 100;
}

/** Taka (may be a string with Bangla digits / commas / ৳ / "tk") -> poisha integer. Returns null if not parseable. */
export function parseTakaToMinor(input: string | number): number | null {
  if (typeof input === "number") return Number.isFinite(input) ? Math.round(input * 100) : null;
  const cleaned = toLatinDigits(input)
    .replace(/৳|tk\.?|taka|bdt|টাকা/gi, "")
    .replace(/[,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  return Math.round(Number(cleaned) * 100);
}

/**
 * Formats BDT money from poisha: 125000 -> "৳১,২৫০" (bn) / "৳1,250" (en).
 * Fractional poisha are shown only when non-zero ("৳১,২৫০.৫০").
 */
export function formatBDT(minor: number, locale: UiLocale, options: { symbol?: boolean } = {}): string {
  const negative = minor < 0;
  const abs = Math.abs(minor);
  const hasFraction = abs % 100 !== 0;
  const formatted = new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(abs / 100);
  const body = localizeDigits(formatted, locale);
  const symbol = options.symbol === false ? "" : "৳";
  return `${negative ? "-" : ""}${symbol}${body}`;
}

function partsInZone(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    weekday: "short",
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
  return {
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
    hour: get("hour"),
    minute: get("minute"),
    dayPeriod: get("dayPeriod").toUpperCase(),
  };
}

/** "৩:১২ PM" (bn) / "3:12 PM" (en) in Asia/Dhaka. */
export function formatTime(input: Date | string | number, locale: UiLocale, timeZone = DEFAULT_TIME_ZONE): string {
  const p = partsInZone(new Date(input), timeZone);
  return `${localizeDigits(`${p.hour}:${p.minute}`, locale)} ${p.dayPeriod}`;
}

const BN_MONTHS = ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"];
const EN_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "১০ ডিসেম্বর ২০২৬" (bn) / "10 Dec 2026" (en). `withYear=false` drops the year. */
export function formatDate(input: Date | string | number, locale: UiLocale, { withYear = true, timeZone = DEFAULT_TIME_ZONE } = {}): string {
  const p = partsInZone(new Date(input), timeZone);
  const month = (locale === "bn" ? BN_MONTHS : EN_MONTHS)[p.month - 1];
  const text = withYear ? `${p.day} ${month} ${p.year}` : `${p.day} ${month}`;
  return localizeDigits(text, locale);
}

/** "১০ ডিসেম্বর, ৩:১২ PM" / "10 Dec, 3:12 PM". */
export function formatDateTime(input: Date | string | number, locale: UiLocale, timeZone = DEFAULT_TIME_ZONE): string {
  return `${formatDate(input, locale, { withYear: false, timeZone })}, ${formatTime(input, locale, timeZone)}`;
}

/** Compact relative time for inbox lists: "এইমাত্র", "৫ মি", "২ ঘ", "৩ দিন" / "now", "5m", "2h", "3d". */
export function formatRelativeShort(input: Date | string | number, locale: UiLocale, now: Date = new Date()): string {
  const diffSec = Math.max(0, Math.round((now.getTime() - new Date(input).getTime()) / 1000));
  if (diffSec < 45) return locale === "bn" ? "এইমাত্র" : "now";
  const min = Math.round(diffSec / 60);
  if (min < 60) return locale === "bn" ? `${toBanglaDigits(min)} মি` : `${min}m`;
  const hr = Math.round(min / 60);
  if (hr < 24) return locale === "bn" ? `${toBanglaDigits(hr)} ঘ` : `${hr}h`;
  const days = Math.round(hr / 24);
  if (days < 7) return locale === "bn" ? `${toBanglaDigits(days)} দিন` : `${days}d`;
  return formatDate(input, locale, { withYear: false });
}

/** Remaining time of the 24h messaging window as "২৩:৪১" / "23:41" (hh:mm). Returns null if expired. */
export function formatCountdown(expiresAt: Date | string | number, locale: UiLocale, now: Date = new Date()): string | null {
  const ms = new Date(expiresAt).getTime() - now.getTime();
  if (ms <= 0) return null;
  const totalMin = Math.floor(ms / 60000);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return localizeDigits(`${h}:${String(m).padStart(2, "0")}`, locale);
}

/** Business day (YYYY-MM-DD) in Asia/Dhaka for a timestamp. */
export function dhakaDate(input: Date | string | number = new Date(), timeZone = DEFAULT_TIME_ZONE): string {
  const p = partsInZone(new Date(input), timeZone);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}
