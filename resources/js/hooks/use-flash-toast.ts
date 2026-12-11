import { router } from '@inertiajs/react';
import { useEffect, useRef } from 'react';
import { toast } from 'sonner';
import type { FlashToast } from '@/types/ui';

function show(data: FlashToast | null | undefined): void {
    if (!data?.message) {
        return;
    }

    const fn = toast[data.type] ?? toast.success;
    fn(data.message, {
        description:
            data.description ??
            (data.type === 'error' && data.code ? data.code : undefined),
    });
}

/**
 * Shows `flash.toast` as a toast: for the initial page and after every successful Inertia visit.
 */
export function useFlashToast(initial?: FlashToast | null): void {
    const shownInitial = useRef(false);

    useEffect(() => {
        if (!shownInitial.current) {
            shownInitial.current = true;
            show(initial);
        }

        // Backend shares `flash.toast` as a page prop (HandleInertiaRequests::share)…
        const offSuccess = router.on('success', (event) => {
            const props = event.detail.page.props as {
                flash?: { toast?: FlashToast | null };
            };
            show(props.flash?.toast);
        });
        // …and Inertia's native `Inertia::flash()` data arrives through the `flash` event.
        const offFlash = router.on('flash', (event) => {
            const flash = (event as CustomEvent).detail?.flash as
                | { toast?: FlashToast }
                | undefined;
            show(flash?.toast);
        });

        return () => {
            offSuccess();
            offFlash();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
}
