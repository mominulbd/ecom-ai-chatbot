import { router, usePage } from '@inertiajs/react';
import * as React from 'react';
import { echo, echoIsConfigured } from '@/lib/echo';
import type { SharedProps } from '@/types';

/**
 * Reloads the given Inertia props when an order is created/updated in this workspace
 * (`order.created` / `order.updated` on the private `workspace.{id}` channel). No-op without Reverb.
 */
export function useOrderRealtime(
    only: string[],
    onEvent?: (
        name: 'order.created' | 'order.updated',
        payload: unknown,
    ) => void,
): void {
    const { workspace } = usePage<SharedProps>().props;
    const key = only.join(',');
    const cb = React.useRef(onEvent);
    cb.current = onEvent;

    React.useEffect(() => {
        if (!workspace?.id || !echoIsConfigured()) {
            return;
        }

        let timer: ReturnType<typeof setTimeout> | undefined;
        const ch = echo().private(`workspace.${workspace.id}`);
        const handler =
            (name: 'order.created' | 'order.updated') => (payload: unknown) => {
                cb.current?.(name, payload);
                clearTimeout(timer);
                timer = setTimeout(
                    () => router.reload({ only: key.split(',') }),
                    400,
                );
            };
        const created = handler('order.created');
        const updated = handler('order.updated');
        ch.listen('.order.created', created);
        ch.listen('.order.updated', updated);

        return () => {
            clearTimeout(timer);
            ch.stopListening('.order.created', created);
            ch.stopListening('.order.updated', updated);
        };
    }, [workspace?.id, key]);
}
