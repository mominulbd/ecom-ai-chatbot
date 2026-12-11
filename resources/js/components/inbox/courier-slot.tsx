import { ShieldCheck } from 'lucide-react';
import * as React from 'react';
import { useT } from '@/i18n';

type SlotContact = {
    id: string;
    name: string;
    phone: string | null;
    avatar_url?: string | null;
};

/**
 * Courier fraud / delivery-history slot. COURIERS owns `@/components/couriers/courier-history`; it is loaded lazily so the
 * inbox keeps working with a placeholder card until that module exists.
 */
const modules = import.meta.glob<{
    CourierHistory: React.ComponentType<{
        contact: never;
        phone?: string | null;
    }>;
}>('/resources/js/components/couriers/courier-history.tsx');
const loader = Object.values(modules)[0];
const LazyHistory = loader
    ? React.lazy(() =>
          loader().then((m) => ({
              default: m.CourierHistory as React.ComponentType<{
                  contact: SlotContact;
                  phone?: string | null;
              }>,
          })),
      )
    : null;

export function CourierRiskCard({ contact }: { contact: SlotContact }) {
    const t = useT();
    const fallback = (
        <div className="rounded-lg border border-default bg-surface p-3.5">
            <div className="flex items-center gap-2 text-label text-primary">
                <ShieldCheck className="size-4 text-secondary" />
                {t('inbox.panel.fraud')}
            </div>
            <p className="mt-1.5 text-label-sm text-primary">
                {t('inbox.panel.fraud_none')}
            </p>
            <p className="mt-0.5 text-caption text-secondary">
                {t('inbox.panel.fraud_none_desc')}
            </p>
        </div>
    );

    return LazyHistory ? (
        <React.Suspense fallback={fallback}>
            <LazyHistory contact={contact} phone={contact.phone} />
        </React.Suspense>
    ) : (
        fallback
    );
}
