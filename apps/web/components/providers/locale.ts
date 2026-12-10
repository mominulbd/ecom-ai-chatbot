"use client";

import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { useCallback, useTransition } from "react";
import { LOCALE_COOKIE, isLocale, type Locale } from "@/i18n/config";
import { api } from "@/lib/api";

/**
 * Switch UI language: writes the NEXT_LOCALE cookie, persists the preference on the user
 * (best effort, when signed in) and re-renders server components.
 */
export function useLocaleSwitcher(options: { persist?: boolean } = {}) {
  const router = useRouter();
  const current = useLocale();
  const [pending, startTransition] = useTransition();
  const locale: Locale = isLocale(current) ? current : "bn";

  const setLocale = useCallback(
    (next: Locale) => {
      if (next === locale) return;
      document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
      document.documentElement.lang = next;
      if (options.persist) void api.call("updateMe", { body: { locale: next } }).catch(() => undefined);
      startTransition(() => router.refresh());
    },
    [locale, options.persist, router],
  );

  return { locale, setLocale, pending };
}
