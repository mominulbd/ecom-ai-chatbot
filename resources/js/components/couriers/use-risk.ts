import * as React from 'react';
import {
    check,
    contact as contactRoute,
    phone as phoneRoute,
} from '@/routes/couriers/risk';
import { courierFetch, CourierApiError } from './api';
import type { RiskCheck } from './types';

type Meta = { enabled: boolean; show_badge: boolean; has_phone?: boolean };

/**
 * Cached BDCourier risk for a contact or phone. Loads the cached row (no quota); when none exists and the
 * fraud check is on, runs one check automatically (`autoCheck`). `refresh()` re-checks (uses quota).
 */
export function useRisk({
    contactId,
    phone,
    autoCheck = true,
}: {
    contactId?: string | null;
    phone?: string | null;
    autoCheck?: boolean;
}) {
    const [risk, setRisk] = React.useState<RiskCheck | null>(null);
    const [meta, setMeta] = React.useState<Meta | null>(null);
    const [loading, setLoading] = React.useState(true);
    const [checking, setChecking] = React.useState(false);
    const [error, setError] = React.useState<string | null>(null);
    const validPhone = phone ? isCompleteBdPhone(phone) : false;
    const key = contactId ?? (validPhone ? phone : '') ?? '';

    const run = React.useCallback(
        async (refresh: boolean) => {
            setChecking(true);
            setError(null);
            try {
                const res = await courierFetch<{ data: RiskCheck; meta: Meta }>(
                    check.url(),
                    {
                        method: 'POST',
                        body: contactId
                            ? { contact_id: contactId, refresh }
                            : { phone, refresh },
                    },
                );
                setRisk(res.data);
                setMeta(res.meta);
            } catch (e) {
                setError(e instanceof CourierApiError ? e.message : String(e));
            } finally {
                setChecking(false);
            }
        },
        [contactId, phone],
    );

    React.useEffect(() => {
        if (!key) {
            setLoading(false);
            setRisk(null);
            setMeta({ enabled: true, show_badge: true, has_phone: false });

            return;
        }
        let cancelled = false;
        setLoading(true);
        setError(null);
        const timer = window.setTimeout(
            () => {
                const url = contactId
                    ? contactRoute.url(contactId)
                    : phoneRoute.url({ query: { phone: phone ?? '' } });
                courierFetch<{ data: RiskCheck | null; meta: Meta }>(url)
                    .then((res) => {
                        if (cancelled) {
                            return;
                        }
                        setRisk(res.data);
                        setMeta(res.meta);
                        if (
                            !res.data &&
                            autoCheck &&
                            res.meta.enabled &&
                            res.meta.has_phone
                        ) {
                            void run(false);
                        }
                    })
                    .catch(
                        (e) =>
                            !cancelled &&
                            setError(
                                e instanceof CourierApiError
                                    ? e.message
                                    : String(e),
                            ),
                    )
                    .finally(() => !cancelled && setLoading(false));
            },
            contactId ? 0 : 400,
        );

        return () => {
            cancelled = true;
            window.clearTimeout(timer);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key]);

    return {
        risk,
        meta,
        loading,
        checking,
        error,
        refresh: () => run(true),
        check: () => run(false),
    };
}

/** 01XXXXXXXXX / 8801XXXXXXXXX / +8801XXXXXXXXX (Bangla digits ok) — avoids checking half-typed numbers. */
export function isCompleteBdPhone(input: string): boolean {
    const digits = input
        .replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)))
        .replace(/\D/g, '');

    return /^(?:88)?01[3-9]\d{8}$/.test(digits);
}
