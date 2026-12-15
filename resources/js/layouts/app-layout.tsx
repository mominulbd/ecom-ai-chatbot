import type * as React from 'react';
import { AppSidebar } from '@/components/shell/app-sidebar';
import { CommandPaletteProvider } from '@/components/shell/command-palette';
import { ImpersonationBanner } from '@/components/shell/impersonation-banner';
import { IncidentBanner } from '@/components/shell/incident-banner';
import { MobileHeader, MobileTabBar } from '@/components/shell/mobile-nav';
import { SidebarProvider, useSidebar } from '@/components/shell/sidebar-state';
import { TopBar } from '@/components/shell/top-bar';
import { useT } from '@/i18n';
import { cn } from '@/lib/utils';
import type { BreadcrumbItem } from '@/types';

export type AppLayoutProps = {
    children: React.ReactNode;
    /** Top-bar breadcrumbs. Set from a page with `Page.layout = () => ({ breadcrumbs: [...] })`. */
    breadcrumbs?: BreadcrumbItem[];
    /** Extra top-bar actions (rendered before the search). */
    topBarActions?: React.ReactNode;
    /**
     * `default`: Figma content frame — padding 32 (16 on mobile), max width 1120 + gap 24.
     * `full`: no padding / max width (inbox, split views); the page owns its scroll areas.
     * `wide`: padding, no max width (tables).
     */
    content?: 'default' | 'full' | 'wide';
};

/**
 * App shell — Figma 03 Dashboard frames (33:26751 & co.): dark sidebar (256 / 72 collapsed) + main
 * column (Top Bar 64 + content). Below md: Mobile header (65) + content + Mobile Tab Bar (87).
 */
export default function AppLayout(props: AppLayoutProps) {
    return (
        <SidebarProvider>
            <CommandPaletteProvider>
                <Shell {...props} />
            </CommandPaletteProvider>
        </SidebarProvider>
    );
}

function Shell({
    children,
    breadcrumbs = [],
    topBarActions,
    content = 'default',
}: AppLayoutProps) {
    const t = useT();
    const { open } = useSidebar();

    return (
        <div className="flex min-h-dvh flex-col bg-canvas">
            <a
                href="#content"
                className="sr-only z-50 rounded-md bg-surface px-3 py-2 text-label text-primary shadow-md focus:not-sr-only focus:fixed focus:start-3 focus:top-3"
            >
                {t('core.shell.skip_to_content')}
            </a>
            <ImpersonationBanner />
            <IncidentBanner />
            <div className="flex min-h-0 flex-1">
                <aside className="sticky top-0 hidden h-dvh shrink-0 md:block">
                    <AppSidebar collapsed={!open} />
                </aside>
                <div className="flex min-w-0 flex-1 flex-col">
                    <TopBar breadcrumbs={breadcrumbs} actions={topBarActions} />
                    <MobileHeader />
                    <main
                        id="content"
                        tabIndex={-1}
                        className={cn(
                            'flex min-w-0 flex-1 flex-col outline-none',
                            content !== 'full' &&
                                'gap-6 p-4 pb-[calc(87px+16px)] md:p-8',
                            content === 'full' && 'pb-[87px] md:pb-0',
                        )}
                    >
                        {content === 'default' ? (
                            // Full width by design (founder request): pages fill the space next to the sidebar.
                            <div className="flex w-full flex-col gap-6">
                                {children}
                            </div>
                        ) : (
                            children
                        )}
                    </main>
                </div>
            </div>
            <MobileTabBar />
        </div>
    );
}
