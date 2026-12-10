/**
 * i18n configuration — Bangla first, English toggle.
 * Locale lives in a cookie (no locale prefix in URLs).
 */
export const locales = ["bn", "en"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "bn";

/** Cookie read by next-intl's request config and written by the language toggle. */
export const LOCALE_COOKIE = "NEXT_LOCALE";

/** All merchants are in Bangladesh. */
export const TIME_ZONE = "Asia/Dhaka";

/**
 * Message namespaces — one JSON file per feature in messages/{locale}/{namespace}.json.
 * Ownership: each feature team owns its namespace file(s); `common` is shared.
 */
export const namespaces = [
  "common",
  "landing",
  "auth",
  "onboarding",
  "home",
  "inbox",
  "comments",
  "ai",
  "knowledge",
  "testlab",
  "catalog",
  "orders",
  "channels",
  "team",
  "settings",
  "tutorials",
  "admin",
  "legal",
] as const;
export type Namespace = (typeof namespaces)[number];

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (locales as readonly string[]).includes(value);
}

/** BCP-47 tags used for Intl formatting. en uses en-IN for lakh grouping (৳1,25,000). */
export const intlLocale: Record<Locale, string> = {
  bn: "bn-BD",
  en: "en-IN",
};
