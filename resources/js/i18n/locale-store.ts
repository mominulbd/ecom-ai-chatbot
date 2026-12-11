/**
 * The current UI locale as a tiny external store (no React), so pure helpers such as
 * `lib/format.ts` and `t()` can read it outside components. React code should use `useLocale()`.
 */
export type Locale = 'bn' | 'en';

export const LOCALES: readonly Locale[] = ['bn', 'en'];
export const DEFAULT_LOCALE: Locale = 'bn';

function initialLocale(): Locale {
    if (typeof document !== 'undefined') {
        const lang = document.documentElement.lang;

        if (lang === 'en' || lang === 'bn') {
            return lang;
        }
    }

    return DEFAULT_LOCALE;
}

let current: Locale = initialLocale();
const listeners = new Set<() => void>();

export function getLocale(): Locale {
    return current;
}

export function isLocale(value: unknown): value is Locale {
    return value === 'bn' || value === 'en';
}

/** Updates the locale and `<html lang>` (which switches fonts and BN line-heights in CSS). */
export function setLocale(locale: Locale): void {
    if (typeof document !== 'undefined') {
        document.documentElement.lang = locale;
    }

    if (locale === current) {
        return;
    }

    current = locale;
    listeners.forEach((l) => l());
}

export function subscribeLocale(listener: () => void): () => void {
    listeners.add(listener);

    return () => listeners.delete(listener);
}
