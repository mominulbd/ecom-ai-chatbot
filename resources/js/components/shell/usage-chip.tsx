import { usePage } from '@inertiajs/react';
import { Sparkles } from 'lucide-react';
import { useT } from '@/i18n';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';

/**
 * Usage Chip — Figma 41:79936: 30px pill, padding 4/12/4/8, border/default; 16px sparkles (accent),
 * "AI রিপ্লাই" Label/Small (text/secondary), 48×4 meter (bg/muted → AI gradient), value Label/Small.
 * Renders only when the `usage` shared prop is present.
 */
export function UsageChip({ className }: { className?: string }) {
    const t = useT();
    const usage = usePage().props.usage;

    if (!usage || !usage.limit) {
        return null;
    }

    const pct = Math.min(100, Math.round((usage.used / usage.limit) * 100));

    return (
        <div
            className={cn(
                'flex h-[30px] shrink-0 items-center gap-2 rounded-full border border-default py-1 ps-2 pe-3',
                className,
            )}
            title={`${t('core.shell.ai_replies')} ${pct}%`}
        >
            <Sparkles className="size-4 text-accent" aria-hidden />
            <span className="text-label-sm whitespace-nowrap text-secondary">
                {t('core.shell.ai_replies')}
            </span>
            <span
                className="h-1 w-12 overflow-hidden rounded-full bg-muted"
                role="meter"
                aria-valuenow={pct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={t('core.shell.ai_replies')}
            >
                <span
                    className={cn(
                        'block h-full rounded-full',
                        pct >= 90 ? 'bg-danger' : 'bg-ai-meter',
                    )}
                    style={{ width: `${pct}%` }}
                />
            </span>
            <span className="text-label-sm whitespace-nowrap text-primary tabular">
                {formatNumber(usage.used)} / {formatNumber(usage.limit)}
            </span>
        </div>
    );
}
