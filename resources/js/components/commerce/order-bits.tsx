import { CheckCircle2, Clock, Phone as PhoneIcon, XCircle } from 'lucide-react';
import { ChannelIcon } from '@/components/ui/channel-icon';
import {
    OrderStatusChip,
    type OrderStatus as ChipStatus,
} from '@/components/ui/status-pill';
import { useT } from '@/i18n';
import { cn } from '@/lib/utils';
import type { Order, OrderStatus } from './types';

/** Commerce "draft" is the Figma "নতুন" (awaiting confirmation) state → warning chip with a clock. */
const CHIP: Record<OrderStatus, ChipStatus> = {
    draft: 'pending',
    confirmed: 'confirmed',
    packed: 'packed',
    shipped: 'shipped',
    delivered: 'delivered',
    cancelled: 'cancelled',
    returned: 'returned',
};

export function OrderStatusBadge({
    status,
    className,
}: {
    status: OrderStatus;
    className?: string;
}) {
    const t = useT();

    return (
        <OrderStatusChip
            status={CHIP[status]}
            label={t(`commerce.status.${status}`)}
            className={className}
        />
    );
}

/** Figma "কনফার্মেশন" column: অপেক্ষমাণ · বাটনে কনফার্ম · কলে কনফার্ম · উত্তর নেই. */
export function ConfirmationPill({
    order,
}: {
    order: Pick<Order, 'status' | 'confirmation_method' | 'cancel_reason'>;
}) {
    const t = useT();
    let tone = 'bg-success-subtle text-success-text';
    let key = 'manual';

    if (order.status === 'draft') {
        tone = 'bg-warning-subtle text-warning-text';
        key = 'pending';
    } else if (order.status === 'cancelled' && !order.confirmation_method) {
        tone = 'bg-danger-subtle text-danger-text';
        key = 'no_answer';
    } else if (order.confirmation_method === 'button') {
        key = 'button';
    } else if (order.confirmation_method === 'call') {
        tone = 'bg-info-subtle text-info-text';
        key = 'call';
    }

    return (
        <span
            className={cn(
                'inline-flex h-6 items-center gap-1.5 rounded-sm px-2 text-label-sm whitespace-nowrap',
                tone,
            )}
        >
            <span className="size-1.5 rounded-full bg-current" aria-hidden />
            {t(`commerce.confirmation.${key}`)}
        </span>
    );
}

export function SourceIcon({
    order,
    size = 16,
}: {
    order: Pick<Order, 'channel' | 'source'>;
    size?: number;
}) {
    const ch =
        order.channel ??
        (['messenger', 'instagram', 'whatsapp', 'tiktok', 'facebook'].includes(
            order.source,
        )
            ? order.source
            : null);

    if (ch) {
        return (
            <ChannelIcon
                channel={ch === 'comment' ? 'facebook' : ch}
                size={size}
            />
        );
    }

    return <PhoneIcon className="size-4 text-tertiary" aria-hidden />;
}

export const CONFIRM_ICONS = { pending: Clock, ok: CheckCircle2, no: XCircle };
