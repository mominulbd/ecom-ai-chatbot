/**
 * i18n for React pages. Strings live in `lang/{bn,en}/<domain>.php` (and optional `lang/{bn,en}.json`);
 * the Vite plugin in `./vite-plugin.ts` compiles them into the `virtual:ecom-lang` module at dev/build
 * time, so a new `lang/bn/<domain>.php` file works with `t('domain.key')` immediately (the dev server
 * reloads when a lang file changes).
 *
 *   const t = useT();                       // re-renders when the locale changes
 *   t('core.nav.inbox')                     // "ইনবক্স"
 *   t('inbox.unread', { count: 5 })         // "৫টি অপঠিত" — numeric params get locale digits
 *   t('orders.items', { count: n })         // pluralised when the message has `|`
 *   t('core.greeting', { name: user.name }) // ":name" replacement (":Name" / ":NAME" too)
 *
 * Outside components use the plain `t()` export (reads the current locale).
 */
import { useCallback, useSyncExternalStore } from 'react';
import catalog from 'virtual:ecom-lang';
import { formatNumber } from '@/lib/format';
import {
    DEFAULT_LOCALE,
    getLocale,
    setLocale,
    subscribeLocale,
} from './locale-store';
import type { Locale } from './locale-store';
import { translate } from './translator';
import type { Catalog, TranslateParams } from './translator';

export { getLocale, isLocale, LOCALES, DEFAULT_LOCALE } from './locale-store';
export type { Locale } from './locale-store';
export type { TranslateParams } from './translator';

const FALLBACK: Locale = 'en';
const messages = catalog as Catalog;
const warned = new Set<string>();

function localiseParams(
    params: TranslateParams | undefined,
    locale: Locale,
): TranslateParams | undefined {
    if (!params) {
        return params;
    }

    const out: TranslateParams = {};

    for (const [k, v] of Object.entries(params)) {
        out[k] =
            typeof v === 'number'
                ? formatNumber(v, locale, { maximumFractionDigits: 2 })
                : v;
    }

    return out;
}

/** Translate `key` in `locale` (defaults to the current UI locale). Returns the key when missing. */
export function translateKey(
    key: string,
    params?: TranslateParams,
    locale: Locale = getLocale(),
): string {
    const count = typeof params?.count === 'number' ? params.count : undefined;
    const result = translate(
        messages,
        locale,
        FALLBACK,
        key,
        localiseParams(params, locale),
        count,
    );

    if (result === undefined) {
        if (import.meta.env.DEV && !warned.has(key)) {
            warned.add(key);
            console.warn(`[i18n] missing translation: ${key}`);
        }

        return key;
    }

    return result;
}

/** Non-reactive translate (current locale). Prefer `useT()` inside components. */
export function t(key: string, params?: TranslateParams): string {
    return translateKey(key, params);
}

/** Whether a key exists in the current (or fallback) locale. */
export function hasTranslation(
    key: string,
    locale: Locale = getLocale(),
): boolean {
    return translate(messages, locale, FALLBACK, key) !== undefined;
}

export function useLocale(): Locale {
    return useSyncExternalStore(
        subscribeLocale,
        getLocale,
        () => DEFAULT_LOCALE,
    );
}

export type TFunction = (key: string, params?: TranslateParams) => string;

/** Reactive translate function bound to the current locale. */
export function useT(): TFunction {
    const locale = useLocale();

    return useCallback(
        (key: string, params?: TranslateParams) =>
            translateKey(key, params, locale),
        [locale],
    );
}

/** Applies the locale on the client (html[lang], store). Called from the app root on every page. */
export function applyLocale(locale: Locale): void {
    setLocale(locale);
}
