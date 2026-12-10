/**
 * Admin console formatting: English, Latin digits, Asia/Dhaka time (the console is English-only).
 * Lakh-style grouping (en-IN) is used for counts to match the rest of the product.
 */
const TZ = "Asia/Dhaka";

const intFmt = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const compactFmt = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const usdFmt = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const usdPreciseFmt = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 4 });
const dateTimeFmt = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
const dateFmt = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, day: "2-digit", month: "short", year: "numeric" });
const shortDateFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "2-digit", month: "short" });
const timeFmt = new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" });

export const num = (v: number) => intFmt.format(v);
export const compact = (v: number) => compactFmt.format(v);
/** Small amounts (< $1) keep up to 4 decimals so per-tenant AI cost isn't shown as $0.00. */
export const usd = (v: number) => (v !== 0 && Math.abs(v) < 1 ? usdPreciseFmt.format(v) : usdFmt.format(v));
export const bdt = (minor: number) => `৳${intFmt.format(Math.round(minor / 100))}`;
export const dateTime = (iso: string) => dateTimeFmt.format(new Date(iso));
export const date = (iso: string) => dateFmt.format(new Date(iso));
export const time = (iso: string) => timeFmt.format(new Date(iso));
/** YYYY-MM-DD (business day) -> "05 Dec". */
export const day = (ymd: string) => shortDateFmt.format(new Date(`${ymd}T00:00:00Z`));

export function relative(iso: string | null, now: number = Date.now()): string {
  if (!iso) return "never";
  const diff = Math.round((now - new Date(iso).getTime()) / 1000);
  const abs = Math.abs(diff);
  const suffix = diff >= 0 ? "ago" : "from now";
  if (abs < 45) return diff >= 0 ? "just now" : "in a moment";
  if (abs < 3600) return `${Math.round(abs / 60)}m ${suffix}`;
  if (abs < 86_400) return `${Math.round(abs / 3600)}h ${suffix}`;
  if (abs < 30 * 86_400) return `${Math.round(abs / 86_400)}d ${suffix}`;
  return date(iso);
}

export function countdown(expiresAt: string, now: number = Date.now()): string {
  const ms = Math.max(0, new Date(expiresAt).getTime() - now);
  const m = Math.floor(ms / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  return `${m}:${String(s).padStart(2, "0")}`;
}

/** Today in Asia/Dhaka as YYYY-MM-DD. */
export function dhakaToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

export function addDays(ymd: string, days: number): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export const CHANNEL_NAMES: Record<string, string> = {
  messenger: "Messenger",
  fb_comments: "FB comments",
  instagram: "Instagram",
  whatsapp: "WhatsApp",
};

export const PROVIDER_NAMES: Record<string, string> = {
  meta_page: "Facebook Page",
  meta_instagram: "Instagram",
  meta_whatsapp: "WhatsApp",
};
