import * as React from 'react';
import { KpiCard } from '@/components/ui';
import { useLocale } from '@/i18n';
import { fmtKpiDelta, fmtKpiValue, kpiTrend } from './format';
import type { Kpi } from './types';

export type KpiSpec = {
    kpi: Kpi;
    label: string;
    comparison?: React.ReactNode;
    icon: React.ReactNode;
    tone?: 'brand' | 'ai' | 'success' | 'warning' | 'danger' | 'info';
};

/** Figma KPI row: 4 columns at 1440, gap 16; wraps to 2 / 1 on smaller screens. */
export function KpiGrid({ items }: { items: KpiSpec[] }) {
    const locale = useLocale();

    return (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {items.map((s) => (
                <KpiCard
                    key={s.label}
                    label={s.label}
                    value={
                        <span className="tabular">
                            {fmtKpiValue(s.kpi, locale)}
                        </span>
                    }
                    delta={fmtKpiDelta(s.kpi, locale)}
                    trend={kpiTrend(s.kpi)}
                    lowerIsBetter={s.kpi.lower_is_better}
                    comparison={s.comparison}
                    icon={s.icon}
                    iconTone={s.tone ?? 'brand'}
                />
            ))}
        </div>
    );
}
