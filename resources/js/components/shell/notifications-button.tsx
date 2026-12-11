import { usePage } from '@inertiajs/react';
import { Bell, BellOff } from 'lucide-react';
import { EmptyState } from '@/components/ui/empty-state';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover';
import { Tooltip } from '@/components/ui/tooltip';
import { useT } from '@/i18n';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';

/**
 * Bell + notifications popover (Figma 34:121748 layout: 400px panel, header H4 + mark-all link).
 * Count from `counters.notifications`. The list itself belongs to the notifications domain; pass
 * `children` to render items, otherwise the empty state shows.
 */
export function NotificationsButton({
    children,
    onMarkAllRead,
}: {
    children?: React.ReactNode;
    onMarkAllRead?: () => void;
}) {
    const t = useT();
    const count = usePage().props.counters?.notifications ?? 0;

    return (
        <Popover>
            <Tooltip content={t('core.shell.notifications')}>
                <PopoverTrigger
                    aria-label={
                        count
                            ? `${t('core.shell.notifications')} (${formatNumber(count)})`
                            : t('core.shell.notifications')
                    }
                    className="relative flex size-10 shrink-0 items-center justify-center rounded-md text-primary transition-colors outline-none hover:bg-hover focus-visible:shadow-focus data-[state=open]:bg-hover"
                >
                    <Bell className="size-5" aria-hidden />
                    {count > 0 ? (
                        <span className="absolute end-0.5 top-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-danger-subtle px-1.5 text-label-sm text-danger-text tabular ring-2 ring-surface">
                            {formatNumber(Math.min(count, 99))}
                        </span>
                    ) : null}
                </PopoverTrigger>
            </Tooltip>
            <PopoverContent
                align="end"
                sideOffset={8}
                className="w-[400px] max-w-[calc(100vw-24px)] p-0"
            >
                <div className="flex items-center justify-between border-b border-default px-4 py-3">
                    <h2 className="text-h4 text-primary">
                        {t('core.shell.notifications')}
                    </h2>
                    {onMarkAllRead && count > 0 ? (
                        <button
                            type="button"
                            onClick={onMarkAllRead}
                            className="rounded-xs text-label text-link outline-none hover:underline focus-visible:shadow-focus"
                        >
                            {t('core.shell.mark_all_read')}
                        </button>
                    ) : null}
                </div>
                <div className={cn('max-h-[480px] overflow-y-auto')}>
                    {children ?? (
                        <EmptyState
                            size="sm"
                            icon={<BellOff />}
                            title={t('core.shell.notifications_empty')}
                            description={t(
                                'core.shell.notifications_empty_hint',
                            )}
                        />
                    )}
                </div>
            </PopoverContent>
        </Popover>
    );
}
