"use client";

import { useLocale } from "next-intl";
import { useMemo } from "react";
import type { Locale } from "@/i18n/config";
import { isLocale } from "@/i18n/config";
import * as f from "@/lib/format";

type D = Date | string | number;

/**
 * Formatting helpers bound to the active UI locale (digits follow the language).
 *   const fmt = useFormat();
 *   fmt.bdt(order.totalMinor)   // ৳১,২৫০
 *   fmt.time(msg.createdAt)     // ৩:১২ PM
 */
export function useFormat() {
  const raw = useLocale();
  const locale: Locale = isLocale(raw) ? raw : "bn";
  return useMemo(
    () => ({
      locale,
      digits: (v: string | number) => f.localizeDigits(v, locale),
      number: (v: number, maximumFractionDigits?: number) => f.formatNumber(v, locale, maximumFractionDigits),
      compact: (v: number) => f.formatCompact(v, locale),
      /** Money from poisha (`*Minor`). */
      bdt: (minor: number, o?: { symbol?: boolean }) => f.formatBDT(minor, locale, o),
      /** Percent from 0..100 (`{ ratio: true }` for 0..1). */
      percent: (v: number, o?: { ratio?: boolean }) => f.formatPercent(v, locale, o),
      time: (d: D) => f.formatTime(d, locale),
      date: (d: D, o?: { withYear?: boolean }) => f.formatDate(d, locale, o),
      dateTime: (d: D) => f.formatDateTime(d, locale),
      weekday: (d: D) => f.formatWeekday(d, locale),
      duration: (ms: number, o?: { withSeconds?: boolean }) => f.formatDuration(ms, locale, o),
      relative: (d: D, now?: Date) => f.formatRelative(d, locale, now),
      relativeShort: (d: D, now?: Date) => f.formatRelativeShort(d, locale, now),
    }),
    [locale],
  );
}

export type Formatter = ReturnType<typeof useFormat>;
