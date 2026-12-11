import * as React from 'react';
import type { ChannelKind } from '@/components/ui';
import type { Message } from './types';

/** Re-render every `intervalMs` (waiting timers, 24 h countdown). */
export function useNow(intervalMs = 30_000): number {
    const [now, setNow] = React.useState(() => Date.now());

    React.useEffect(() => {
        const id = window.setInterval(() => setNow(Date.now()), intervalMs);

        return () => window.clearInterval(id);
    }, [intervalMs]);

    return now;
}

/** Inbox channel → UI-kit channel logo. */
export function channelKind(type: string | null | undefined): ChannelKind {
    if (type === 'fb_comments') {
        return 'facebook';
    }

    return (type ?? 'messenger') as ChannelKind;
}

/** Human SLA: first reply within 15 minutes. */
export const SLA_MS = 15 * 60_000;

/** Display ordering: provider time, then id (UUIDv7 is time ordered). */
export function compareMessages(
    a: { sent_at: string; id: string },
    b: { sent_at: string; id: string },
): number {
    const d = new Date(a.sent_at).getTime() - new Date(b.sent_at).getTime();

    return d !== 0 ? d : a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Calendar day in Asia/Dhaka. */
export function dhakaDay(d: string | number | Date): string {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(
        new Date(d),
    );
}

/** Merges a message into a sorted list (realtime upsert). */
export function upsertMessage(list: Message[], m: Message): Message[] {
    const i = list.findIndex(
        (x) =>
            x.id === m.id ||
            (m.client_message_id &&
                x.client_message_id === m.client_message_id),
    );
    const next = i >= 0 ? list.map((x, j) => (j === i ? m : x)) : [...list, m];

    return next.sort(compareMessages);
}

export function newClientId(): string {
    return typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
              const r = (Math.random() * 16) | 0;

              return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
          });
}

/** "m:ss" clock for voice notes (digits localized by the caller). */
export function clock(sec: number | null | undefined): string {
    const s = Math.max(0, Math.round(sec ?? 0));

    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** CSRF-aware JSON POST/GET for the few JSON endpoints (AI suggest, older history). */
export async function jsonFetch<T>(
    url: string,
    method: 'GET' | 'POST' = 'GET',
    payload?: unknown,
): Promise<T> {
    const token = decodeURIComponent(
        document.cookie
            .split('; ')
            .find((c) => c.startsWith('XSRF-TOKEN='))
            ?.split('=')[1] ?? '',
    );
    const res = await fetch(url, {
        method,
        credentials: 'same-origin',
        headers: {
            Accept: 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
            'X-XSRF-TOKEN': token,
            ...(payload === undefined
                ? {}
                : { 'Content-Type': 'application/json' }),
        },
        ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
    });
    const body = await res.json().catch(() => ({}));

    if (!res.ok) {
        throw Object.assign(
            new Error((body as { message?: string }).message ?? res.statusText),
            { code: (body as { code?: string }).code },
        );
    }

    return body as T;
}

/** `window.matchMedia` as state. SSR-safe: renders `initial` on the server and first client pass, then syncs. */
export function useMediaQuery(query: string, initial = false): boolean {
    const [match, setMatch] = React.useState(initial);

    React.useEffect(() => {
        const mq = window.matchMedia(query);
        const on = () => setMatch(mq.matches);
        on();
        mq.addEventListener('change', on);

        return () => mq.removeEventListener('change', on);
    }, [query]);

    return match;
}

/** Handoff reason code (AI domain: customer_request, angry_customer, low_confidence, …) → label via `ai.handoff.reasons.*`. */
export function handoffReasonLabel(
    t: (key: string) => string,
    code: string | null | undefined,
): string | null {
    if (!code) {
        return null;
    }

    const key = `ai.handoff.reasons.${code}`;
    const label = t(key);

    return label === key ? code : label;
}
