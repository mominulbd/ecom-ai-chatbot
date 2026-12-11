import { Monitor, Moon, Sun } from 'lucide-react';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { useAppearance } from '@/hooks/use-appearance';
import type { Appearance } from '@/hooks/use-appearance';
import { useT } from '@/i18n';

/** Theme Switch — Figma 10:719: segmented control with 16px sun / moon (plus system). */
export function ThemeSwitcher({
    className,
    withSystem = true,
    showLabels = false,
}: {
    className?: string;
    withSystem?: boolean;
    showLabels?: boolean;
}) {
    const { appearance, updateAppearance } = useAppearance();
    const t = useT();
    const options = [
        {
            value: 'light' as const,
            icon: <Sun />,
            label: showLabels ? t('core.shell.theme_light') : null,
            ariaLabel: t('core.shell.theme_light'),
        },
        {
            value: 'dark' as const,
            icon: <Moon />,
            label: showLabels ? t('core.shell.theme_dark') : null,
            ariaLabel: t('core.shell.theme_dark'),
        },
        ...(withSystem
            ? [
                  {
                      value: 'system' as const,
                      icon: <Monitor />,
                      label: showLabels ? t('core.shell.theme_system') : null,
                      ariaLabel: t('core.shell.theme_system'),
                  },
              ]
            : []),
    ];

    return (
        <SegmentedControl<Appearance>
            label={t('core.shell.theme')}
            value={appearance}
            onValueChange={updateAppearance}
            options={options}
            className={className}
        />
    );
}
