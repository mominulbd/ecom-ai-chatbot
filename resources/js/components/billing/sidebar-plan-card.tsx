import { Link, usePage } from '@inertiajs/react';
import { useT } from '@/i18n';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';

/**
 * Sidebar plan card (Figma 33:31089 sidebar bottom): "<Plan> plan · N days left", AI replies used / quota with a meter.
 * Reads the `usage` shared prop (billing); renders nothing without it or when the sidebar is collapsed.
 */
export function SidebarPlanCard({
    collapsed = false,
    onNavigate,
}: {
    collapsed?: boolean;
    onNavigate?: () => void;
}) {
    const t = useT();
    const { usage, workspace } = usePage().props;

    if (collapsed || !usage || !usage.limit || !usage.plan_name) {
        return null;
    }

    const pct = Math.min(100, Math.round((usage.used / usage.limit) * 100));
    const canManage =
        workspace?.role === 'owner' || workspace?.role === 'admin';
    const body = (
        <>
            <span className="flex items-center justify-between gap-2 text-label-sm">
                <span className="truncate text-primary">
                    {t('billing.chip.plan', { plan: usage.plan_name })}
                </span>
                <span className="shrink-0 text-secondary">
                    {t('billing.chip.days_left', {
                        days: usage.days_left ?? 0,
                    })}
                </span>
            </span>
            <span className="flex items-center justify-between gap-2 text-label-sm">
                <span className="text-primary">
                    {t('billing.chip.ai_replies')}
                </span>
                <span className="text-secondary tabular">
                    {formatNumber(usage.used)} / {formatNumber(usage.limit)}
                </span>
            </span>
            <span
                className="block h-1.5 overflow-hidden rounded-full bg-[var(--sidebar-border)]"
                aria-hidden
            >
                <span
                    className={cn(
                        'block h-full rounded-full',
                        pct >= 100 || usage.ai_active === false
                            ? 'bg-danger'
                            : pct >= 80
                              ? 'bg-warning'
                              : 'bg-brand',
                    )}
                    style={{ width: `${pct}%` }}
                />
            </span>
        </>
    );
    const classes =
        'mx-0 mb-2 flex flex-col gap-2 rounded-md bg-nav-hover px-3 py-3';

    return canManage ? (
        <Link
            href="/billing"
            onClick={onNavigate}
            className={cn(
                classes,
                'outline-none hover:brightness-110 focus-visible:shadow-focus',
            )}
        >
            {body}
        </Link>
    ) : (
        <div className={classes}>{body}</div>
    );
}
