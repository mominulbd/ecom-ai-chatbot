import { cookies, headers } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import { LOCALE_COOKIE, TIME_ZONE, defaultLocale, isLocale, type Locale } from "./config";
import { loadMessages } from "./messages";

/** Resolves the UI locale: cookie → Accept-Language (bn only if explicitly preferred) → bn. */
export async function resolveLocale(): Promise<Locale> {
  const store = await cookies();
  const fromCookie = store.get(LOCALE_COOKIE)?.value;
  if (isLocale(fromCookie)) return fromCookie;

  const accept = (await headers()).get("accept-language") ?? "";
  const first = accept.split(",")[0]?.trim().toLowerCase() ?? "";
  if (first.startsWith("en") && !accept.toLowerCase().includes("bn")) return "en";
  return defaultLocale;
}

export default getRequestConfig(async ({ requestLocale }) => {
  // `requestLocale` is set when a page/layout calls setRequestLocale or passes `locale`
  // explicitly (e.g. the English-only admin console uses getTranslations({ locale: "en" })).
  const requested = await requestLocale;
  const locale: Locale = isLocale(requested) ? requested : await resolveLocale();

  return {
    locale,
    timeZone: TIME_ZONE,
    messages: await loadMessages(locale),
    now: new Date(),
    formats: {
      dateTime: {
        short: { day: "numeric", month: "short", year: "numeric" },
        long: { day: "numeric", month: "long", year: "numeric" },
        time: { hour: "numeric", minute: "2-digit", hour12: true },
      },
      number: {
        bdt: { style: "currency", currency: "BDT", maximumFractionDigits: 0 },
        percent: { style: "percent", maximumFractionDigits: 0 },
      },
    },
    onError(error) {
      if (process.env.NODE_ENV !== "production") console.warn(`[i18n] ${error.message}`);
    },
    getMessageFallback({ namespace, key }) {
      return [namespace, key].filter(Boolean).join(".");
    },
  };
});
