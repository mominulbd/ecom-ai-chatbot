import { usePage } from '@inertiajs/react';
import * as React from 'react';

const COOKIE = 'sidebar_state';

function writeCookie(open: boolean): void {
    document.cookie = `${COOKIE}=${open};path=/;max-age=${60 * 60 * 24 * 365};SameSite=Lax`;
}

type SidebarState = {
    open: boolean;
    setOpen: (open: boolean) => void;
    toggle: () => void;
    mobileOpen: boolean;
    setMobileOpen: (open: boolean) => void;
};

const SidebarContext = React.createContext<SidebarState | null>(null);

/** Expanded/collapsed desktop sidebar (persisted in the `sidebar_state` cookie read by the backend) + mobile drawer. */
export function SidebarProvider({ children }: { children: React.ReactNode }) {
    const initial = usePage().props.sidebarOpen;
    const [open, setOpenState] = React.useState<boolean>(initial ?? true);
    const [mobileOpen, setMobileOpen] = React.useState(false);

    const setOpen = React.useCallback((value: boolean) => {
        setOpenState(value);
        writeCookie(value);
    }, []);

    const value = React.useMemo<SidebarState>(
        () => ({
            open,
            setOpen,
            toggle: () => setOpen(!open),
            mobileOpen,
            setMobileOpen,
        }),
        [open, setOpen, mobileOpen],
    );

    React.useEffect(() => {
        function onKey(e: KeyboardEvent) {
            if ((e.metaKey || e.ctrlKey) && e.key === '\\') {
                e.preventDefault();
                setOpen(!open);
            }
        }

        window.addEventListener('keydown', onKey);

        return () => window.removeEventListener('keydown', onKey);
    }, [open, setOpen]);

    return (
        <SidebarContext.Provider value={value}>
            {children}
        </SidebarContext.Provider>
    );
}

export function useSidebar(): SidebarState {
    const ctx = React.useContext(SidebarContext);

    if (!ctx) {
        throw new Error('useSidebar must be used inside <SidebarProvider>');
    }

    return ctx;
}
