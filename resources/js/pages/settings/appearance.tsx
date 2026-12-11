import { Head } from '@inertiajs/react';
import {
    Card,
    CardDescription,
    CardHeader,
    CardTitle,
    CardTitles,
} from '@/components/ui/card';
import { LocaleSwitcher } from '@/components/shell/locale-switcher';
import { ThemeSwitcher } from '@/components/shell/theme-switcher';
import { t as translate, useT } from '@/i18n';

/** Settings › Appearance: theme (light / dark / system) and UI language. */
export default function Appearance() {
    const t = useT();

    return (
        <>
            <Head title={t('core.settings.appearance')} />
            <Card>
                <CardHeader>
                    <CardTitles>
                        <CardTitle>{t('core.shell.theme')}</CardTitle>
                        <CardDescription>
                            {t('core.shell.theme_light')} ·{' '}
                            {t('core.shell.theme_dark')} ·{' '}
                            {t('core.shell.theme_system')}
                        </CardDescription>
                    </CardTitles>
                </CardHeader>
                <ThemeSwitcher showLabels className="self-start" />
            </Card>
            <Card>
                <CardHeader>
                    <CardTitles>
                        <CardTitle>{t('core.shell.language')}</CardTitle>
                        <CardDescription>বাংলা · English</CardDescription>
                    </CardTitles>
                </CardHeader>
                <LocaleSwitcher className="self-start" />
            </Card>
        </>
    );
}

Appearance.layout = () => ({
    breadcrumbs: [
        { label: translate('core.settings.title'), href: '/settings' },
        { label: translate('core.settings.appearance') },
    ],
});
