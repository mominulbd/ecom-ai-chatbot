import { useFlashToast } from '@/hooks/use-flash-toast';
import type { FlashToast } from '@/types';

/**
 * Mount once (app.tsx, outside the Inertia page tree): shows `flash.toast` as a sonner toast for the
 * initial page and after every successful visit.
 */
export function FlashToaster({ initial }: { initial?: FlashToast | null }) {
    useFlashToast(initial);

    return null;
}
