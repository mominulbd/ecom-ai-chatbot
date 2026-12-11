import * as React from 'react';
import analytics from '@/routes/analytics';
import type { Filters } from './types';

export type AnalyticsCtx = { filters: Filters; canExport: boolean };

export const AnalyticsContext = React.createContext<AnalyticsCtx | null>(null);

export function useAnalytics(): AnalyticsCtx {
    const ctx = React.useContext(AnalyticsContext);

    if (!ctx) {
        throw new Error('useAnalytics() outside <AnalyticsContext>');
    }

    return ctx;
}

/** Query string for the current period (shared by tabs, export and CSV links). */
export function filterQuery(
    f: Filters,
    extra: Record<string, string | undefined> = {},
): Record<string, string> {
    const q: Record<string, string> = {};

    if (f.preset === 'custom') {
        q.from = f.from;
        q.to = f.to;
    } else {
        q.preset = f.preset;
    }

    if (f.compare) {
        q.compare = '1';
    }

    if (f.channels.length) {
        q.channels = f.channels.join(',');
    }

    if (f.agent_id) {
        q.agent_id = f.agent_id;
    }

    for (const [k, v] of Object.entries(extra)) {
        if (v !== undefined) {
            q[k] = v;
        }
    }

    return q;
}

export function useCsvHref(report: string): string {
    const { filters } = useAnalytics();

    return analytics.export.url({ query: filterQuery(filters, { report }) });
}
