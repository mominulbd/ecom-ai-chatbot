import * as React from 'react';
import { status as statusRoute } from '@/routes/tiktok';
import type { TikTokStatus } from './types';

type State = { data: TikTokStatus | null; loading: boolean; error: boolean };

/** Loads GET /tiktok/status (JSON). Used by the channel card, which lives on pages that do not carry TikTok props. */
export function useTikTokStatus(initial?: TikTokStatus | null) {
    const [state, setState] = React.useState<State>({
        data: initial ?? null,
        loading: !initial,
        error: false,
    });

    const reload = React.useCallback(async () => {
        setState((s) => ({ ...s, loading: true, error: false }));

        try {
            const res = await fetch(statusRoute().url, {
                credentials: 'same-origin',
                headers: {
                    Accept: 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                },
            });

            if (!res.ok) {
                throw new Error(`HTTP ${res.status}`);
            }

            const json = (await res.json()) as { data: TikTokStatus };
            setState({ data: json.data, loading: false, error: false });
        } catch {
            setState((s) => ({ ...s, loading: false, error: true }));
        }
    }, []);

    React.useEffect(() => {
        if (!initial) {
            void reload();
        }
    }, [initial, reload]);

    return { ...state, reload };
}
