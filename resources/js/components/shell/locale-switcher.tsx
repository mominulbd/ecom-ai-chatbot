import { router } from '@inertiajs/react';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { applyLocale, useLocale, useT } from '@/i18n';
import type { Locale } from '@/i18n';
import { cn } from '@/lib/utils';
import { update as localeUpdate } from '@/routes/locale';

/** Switch the UI language: applies instantly, then persists with POST /locale (session + user). */
export function switchLocale(locale: Locale): void {
    applyLocale(locale);
    router.post(
        localeUpdate.url(),
        { locale },
        { preserveScroll: true, preserveState: true },
    );
}

/**
 * Language Switch — Figma 10:679: segmented "বাংলা | EN". The BN label always renders in Bangla type and
 * the EN label in Latin type, whatever the current UI language.
 */
export function LocaleSwitcher({
    className,
    size,
}: {
    className?: string;
    size?: 'sm' | 'md';
}) {
    const locale = useLocale();
    const t = useT();

    return (
        <SegmentedControl<Locale>
            label={t('core.shell.language')}
            value={locale}
            onValueChange={(v) => v !== locale && switchLocale(v)}
            size={size}
            className={cn(className)}
            options={[
                {
                    value: 'bn',
                    label: (
                        <span lang="bn" className="font-bengali">
                            বাংলা
                        </span>
                    ),
                },
                { value: 'en', label: <span lang="en">EN</span> },
            ]}
        />
    );
}
