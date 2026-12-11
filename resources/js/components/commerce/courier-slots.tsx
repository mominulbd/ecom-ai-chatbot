import { CourierHistory } from '@/components/couriers/courier-history';
import { CourierPanel } from '@/components/couriers/courier-panel';
import type { CustomerSummary, Order } from './types';

/**
 * Slots owned by the COURIERS domain, mounted by Commerce:
 * - order detail: `CourierPanel` (booking + tracking) and the compact `CourierHistory` risk row in the customer card;
 * - order form: `CourierHistory` (delivery record / fraud check for the typed phone).
 * Direct imports (no React.lazy) so SSR (renderToString) stays Suspense-free.
 */
export function CourierPanelSlot({ order }: { order: Order }) {
    return <CourierPanel order={order} />;
}

export function CourierHistorySlot({
    contact,
    phone,
    variant,
}: {
    contact: CustomerSummary | null;
    phone?: string | null;
    variant?: 'auto' | 'full' | 'compact' | 'card';
}) {
    return <CourierHistory contact={contact} phone={phone} variant={variant} />;
}
