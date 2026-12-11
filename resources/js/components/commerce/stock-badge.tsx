import { Badge } from '@/components/ui/badge';
import { useT } from '@/i18n';

/** Stock state pill: স্টকে আছে / কম স্টক / স্টক শেষ (Figma Products + Inventory). */
export function StockBadge({
    state,
    className,
}: {
    state: 'in' | 'low' | 'out' | 'untracked' | 'draft';
    className?: string;
}) {
    const t = useT();
    const tone =
        state === 'in'
            ? 'success'
            : state === 'low'
              ? 'warning'
              : state === 'out'
                ? 'danger'
                : 'neutral';

    return (
        <Badge
            tone={tone}
            size="sm"
            dot={state !== 'in' && state !== 'draft'}
            className={className}
        >
            {t(`commerce.stock.${state}`)}
        </Badge>
    );
}
