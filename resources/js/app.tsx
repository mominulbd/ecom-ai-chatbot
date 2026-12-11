import { createInertiaApp, router } from '@inertiajs/react';
import { FlashToaster } from '@/components/shell/flash-toaster';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { initializeTheme } from '@/hooks/use-appearance';
import { applyLocale, isLocale } from '@/i18n';
import { configureRealtime } from '@/lib/echo';
import { setTimeZone } from '@/lib/format';
import AdminLayout from '@/layouts/admin-layout';
import AppLayout from '@/layouts/app-layout';
import AuthLayout from '@/layouts/auth-layout';
import OnboardingLayout from '@/layouts/onboarding-layout';
import SettingsLayout from '@/layouts/settings/layout';
import type { SharedProps } from '@/types';

const appName = import.meta.env.VITE_APP_NAME || 'Ecom AI Chat';

/** Keep <html lang>, the i18n store and the formatter time zone in sync with the shared props. */
function syncFromProps(props: Partial<SharedProps>): void {
    if (props.locale && isLocale(props.locale)) {
        applyLocale(props.locale);
    }

    if (props.workspace?.timezone) {
        setTimeZone(props.workspace.timezone);
    }
}

void createInertiaApp({
    title: (title) => (title ? `${title} · ${appName}` : appName),
    /**
     * Default layout per page folder. A page can still pass props to it with
     * `Page.layout = { breadcrumbs: [...] }` / `Page.layout = (props) => ({ ... })`, or opt out with its own layout.
     */
    layout: (name) => {
        switch (true) {
            case name === 'welcome':
            // Workspace feature: public site, global error pages (own full-page layouts).
            case name.startsWith('workspace/public/'):
            case name.startsWith('workspace/errors/'):
                return null;
            // Workspace feature: invitation accept (Figma 01 Auth · Accept invite).
            case name === 'workspace/invite':
                return AuthLayout;
            // Workspace feature: workspace settings pages share the settings sub-navigation.
            case name.startsWith('workspace/settings/'):
                return [AppLayout, SettingsLayout];
            case name.startsWith('auth/'):
                return AuthLayout;
            case name.startsWith('admin/'):
                return AdminLayout;
            case name.startsWith('onboarding/'):
            case name === 'workspace/onboarding':
                return OnboardingLayout;
            case name.startsWith('settings/'):
                return [AppLayout, SettingsLayout];
            default:
                return AppLayout;
        }
    },
    strictMode: true,
    withApp(app, { page }) {
        syncFromProps(page.props as Partial<SharedProps>);
        configureRealtime((page.props as Partial<SharedProps>).reverb);

        return (
            <TooltipProvider delayDuration={300} skipDelayDuration={100}>
                {app}
                <FlashToaster
                    initial={(page.props as Partial<SharedProps>).flash?.toast}
                />
                <Toaster />
            </TooltipProvider>
        );
    },
    progress: {
        color: 'var(--brand-primary)',
        delay: 150,
    },
});

router.on('navigate', (event) => {
    syncFromProps(event.detail.page.props as Partial<SharedProps>);
});

initializeTheme();
