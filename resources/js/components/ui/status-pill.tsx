import { ArrowLeft, Check, CheckCircle2, Circle, Clock, Package, Pencil, Sparkles, Timer, Truck, User, XCircle } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import * as React from 'react';
import { useT } from '@/i18n';
import { cn } from '@/lib/utils';

/**
 * Status Pill — Figma 11:479 (conversation status). 24px pill, padding 0 8, gap 4, 14px icon, Label/Small.
 * Labels come from `core.status.*` (BN: খোলা, অপেক্ষমাণ, সমাধান হয়েছে, স্নুজড, এআই, মানুষ).
 */
export type ConversationStatus = 'open' | 'pending' | 'resolved' | 'snoozed' | 'ai' | 'human';

const PILL: Record<ConversationStatus, { icon: LucideIcon; className: string }> = {
    open: { icon: Circle, className: 'bg-info-subtle text-info-text' },
    pending: { icon: Clock, className: 'bg-warning-subtle text-warning-text' },
    resolved: { icon: CheckCircle2, className: 'bg-success-subtle text-success-text' },
    snoozed: { icon: Timer, className: 'bg-subtle text-secondary' },
    ai: { icon: Sparkles, className: 'bg-accent-subtle text-accent-text' },
    human: { icon: User, className: 'bg-brand-subtle text-brand-text' },
};

export function StatusPill({ status, label, className }: { status: ConversationStatus; label?: React.ReactNode; className?: string }) {
    const t = useT();
    const { icon: Icon, className: tone } = PILL[status];

    return (
        <span className={cn('inline-flex h-6 shrink-0 items-center gap-1 rounded-full px-2 text-label-sm whitespace-nowrap', tone, className)}>
            <Icon className="size-3.5 shrink-0" aria-hidden />
            {label ?? t(`core.status.${status}`)}
        </span>
    );
}

/**
 * Order Status Chip — Figma 11:719. Radius 6 (not a pill), 24px, padding 0 8, gap 4, 14px icon, Label/Small.
 * Labels from `core.order_status.*` (BN: খসড়া, নতুন, কনফার্মড, প্রসেসিং, প্যাকড, শিপড, ডেলিভারড, রিটার্ন, বাতিল).
 */
export type OrderStatus =
    | 'draft'
    | 'pending'
    | 'confirmed'
    | 'processing'
    | 'packed'
    | 'shipped'
    | 'delivered'
    | 'returned'
    | 'cancelled';

const ORDER: Record<OrderStatus, { icon: LucideIcon; className: string }> = {
    draft: { icon: Pencil, className: 'bg-subtle text-tertiary' },
    pending: { icon: Clock, className: 'bg-warning-subtle text-warning-text' },
    confirmed: { icon: Check, className: 'bg-brand-subtle text-brand-text' },
    processing: { icon: Package, className: 'bg-subtle text-secondary' },
    packed: { icon: Package, className: 'bg-muted text-primary' },
    shipped: { icon: Truck, className: 'bg-info-subtle text-info-text' },
    delivered: { icon: CheckCircle2, className: 'bg-success-subtle text-success-text' },
    returned: { icon: ArrowLeft, className: 'bg-subtle text-secondary' },
    cancelled: { icon: XCircle, className: 'bg-danger-subtle text-danger-text' },
};

export function OrderStatusChip({ status, label, className }: { status: OrderStatus; label?: React.ReactNode; className?: string }) {
    const t = useT();
    const { icon: Icon, className: tone } = ORDER[status] ?? ORDER.draft;

    return (
        <span className={cn('inline-flex h-6 shrink-0 items-center gap-1 rounded-sm px-2 text-label-sm whitespace-nowrap', tone, className)}>
            <Icon className="size-3.5 shrink-0" aria-hidden />
            {label ?? t(`core.order_status.${status}`)}
        </span>
    );
}
