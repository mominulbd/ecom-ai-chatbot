import { router, usePage } from '@inertiajs/react';
import { Moon, Sun } from 'lucide-react';
import * as React from 'react';
import {
    CommandDialog,
    CommandEmpty,
    CommandGroup,
    CommandInput,
    CommandItem,
    CommandList,
    CommandSeparator,
} from '@/components/ui/command';
import { useAppearance } from '@/hooks/use-appearance';
import { useLocale, useT } from '@/i18n';
import { switchLocale } from './locale-switcher';
import { visibleNavItems } from './nav-items';

type PaletteState = { open: boolean; setOpen: (open: boolean) => void };
const PaletteContext = React.createContext<PaletteState>({
    open: false,
    setOpen: () => {},
});

export function useCommandPalette(): PaletteState {
    return React.useContext(PaletteContext);
}

/**
 * ⌘K command palette (Figma 34:128938): jump to any nav destination, switch language/theme.
 * Domains can add commands later by extending nav-items (pages appear automatically).
 */
export function CommandPaletteProvider({
    children,
}: {
    children: React.ReactNode;
}) {
    const [open, setOpen] = React.useState(false);
    const t = useT();
    const locale = useLocale();
    const { workspace, features } = usePage().props;
    const { resolvedAppearance, updateAppearance } = useAppearance();

    React.useEffect(() => {
        function onKey(e: KeyboardEvent) {
            if (
                (e.metaKey || e.ctrlKey) &&
                !e.shiftKey &&
                e.key.toLowerCase() === 'k'
            ) {
                e.preventDefault();
                setOpen((o) => !o);
            }
        }

        window.addEventListener('keydown', onKey);

        return () => window.removeEventListener('keydown', onKey);
    }, []);

    const items = visibleNavItems({ role: workspace?.role ?? null, features });
    const go = (href: string) => {
        setOpen(false);
        router.visit(href);
    };

    return (
        <PaletteContext.Provider value={{ open, setOpen }}>
            {children}
            <CommandDialog
                open={open}
                onOpenChange={setOpen}
                title={t('core.shell.command_palette')}
            >
                <CommandInput
                    placeholder={t('core.shell.command_placeholder')}
                />
                <CommandList>
                    <CommandEmpty>{t('core.common.no_results')}</CommandEmpty>
                    <CommandGroup heading={t('core.shell.go_to')}>
                        {items.flatMap((item) => {
                            const Icon = item.icon;
                            const rows = [
                                <CommandItem
                                    key={item.key}
                                    value={`${t(item.labelKey)} ${item.key}`}
                                    onSelect={() => go(item.href)}
                                >
                                    <Icon />
                                    {t(item.labelKey)}
                                </CommandItem>,
                            ];

                            for (const child of item.children ?? []) {
                                const ChildIcon = child.icon ?? Icon;
                                rows.push(
                                    <CommandItem
                                        key={child.key}
                                        value={`${t(child.labelKey)} ${child.key}`}
                                        onSelect={() => go(child.href)}
                                    >
                                        <ChildIcon />
                                        <span className="text-tertiary">
                                            {t(item.labelKey)} /
                                        </span>{' '}
                                        {t(child.labelKey)}
                                    </CommandItem>,
                                );
                            }

                            return rows;
                        })}
                    </CommandGroup>
                    <CommandSeparator />
                    <CommandGroup heading={t('core.shell.theme')}>
                        <CommandItem
                            value="theme toggle dark light"
                            onSelect={() => {
                                updateAppearance(
                                    resolvedAppearance === 'dark'
                                        ? 'light'
                                        : 'dark',
                                );
                                setOpen(false);
                            }}
                        >
                            {resolvedAppearance === 'dark' ? <Sun /> : <Moon />}
                            {resolvedAppearance === 'dark'
                                ? t('core.shell.theme_light')
                                : t('core.shell.theme_dark')}
                        </CommandItem>
                        <CommandItem
                            value="language bangla english"
                            onSelect={() => {
                                switchLocale(locale === 'bn' ? 'en' : 'bn');
                                setOpen(false);
                            }}
                        >
                            <span className="flex size-4 items-center justify-center text-[11px] font-semibold">
                                {locale === 'bn' ? 'EN' : 'অ'}
                            </span>
                            {locale === 'bn' ? 'English' : 'বাংলা'}
                        </CommandItem>
                    </CommandGroup>
                </CommandList>
            </CommandDialog>
        </PaletteContext.Provider>
    );
}
