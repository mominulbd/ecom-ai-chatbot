import { Download } from 'lucide-react';
import * as React from 'react';
import {
    Bar,
    BarChart,
    CartesianGrid,
    Line,
    LineChart,
    ReferenceLine,
    ResponsiveContainer,
    Tooltip as RTooltip,
    XAxis,
    YAxis,
} from 'recharts';
import {
    Button,
    Card,
    CardAction,
    CardDescription,
    CardHeader,
    CardTitle,
    CardTitles,
    Tooltip,
} from '@/components/ui';
import { useLocale, useT } from '@/i18n';
import { formatCompact, localizeDigits } from '@/lib/format';
import { cn } from '@/lib/utils';
import { clockHour, weekdayName } from './format';
import type { Heatmap as HeatmapData } from './types';

/**
 * Analytics chart kit (Figma 12). Colours come only from tokens: single series = brand/primary,
 * AI = brand/accent, people = status/info, channels = channel/*, previous period = dashed text/tertiary,
 * targets = dashed status tokens, gridlines = border/subtle. No gradients, no dual axes.
 */

export const C = {
    primary: 'var(--brand-primary)',
    ai: 'var(--brand-accent)',
    human: 'var(--status-info)',
    previous: 'var(--text-tertiary)',
    success: 'var(--status-success)',
    danger: 'var(--status-danger)',
    warning: 'var(--status-warning)',
    grid: 'var(--border-subtle)',
    axis: 'var(--text-tertiary)',
} as const;

/* ------------------------------------------------------------------ card + legend */

export function ChartCard({
    title,
    description,
    action,
    legend,
    className,
    children,
}: {
    title: React.ReactNode;
    description?: React.ReactNode;
    action?: React.ReactNode;
    legend?: React.ReactNode;
    className?: string;
    children: React.ReactNode;
}) {
    return (
        <Card elevation="xs" className={cn('min-w-0', className)}>
            <CardHeader className="flex-wrap">
                <CardTitles>
                    <CardTitle className="text-title">{title}</CardTitle>
                    {description ? (
                        <CardDescription className="text-caption">
                            {description}
                        </CardDescription>
                    ) : null}
                </CardTitles>
                {legend ? (
                    <div className="flex flex-wrap items-center gap-4 self-center">
                        {legend}
                    </div>
                ) : null}
                {action ? <CardAction>{action}</CardAction> : null}
            </CardHeader>
            {children}
        </Card>
    );
}

export function LegendItem({
    color,
    label,
    dashed,
    logo,
}: {
    color: string;
    label: React.ReactNode;
    dashed?: boolean;
    logo?: React.ReactNode;
}) {
    return (
        <span className="inline-flex items-center gap-1.5 text-caption text-secondary">
            {dashed ? (
                <svg width="14" height="10" aria-hidden className="shrink-0">
                    <line
                        x1="0"
                        x2="14"
                        y1="5"
                        y2="5"
                        stroke={color}
                        strokeWidth="2"
                        strokeDasharray="3 2"
                    />
                </svg>
            ) : (
                <span
                    className="size-2.5 shrink-0 rounded-xs"
                    style={{ background: color }}
                    aria-hidden
                />
            )}
            {logo}
            {label}
        </span>
    );
}

/** CSV link for one table; a plain download (not an Inertia visit). */
export function CsvButton({
    href,
    disabled,
    label,
}: {
    href: string;
    disabled?: boolean;
    label?: string;
}) {
    const t = useT();

    if (disabled) {
        return (
            <Tooltip content={t('analytics.export.locked')}>
                <span>
                    <Button
                        variant="ghost"
                        size="sm"
                        leadingIcon={<Download />}
                        disabled
                    >
                        {label ?? t('analytics.csv')}
                    </Button>
                </span>
            </Tooltip>
        );
    }

    return (
        <Button asChild variant="ghost" size="sm">
            <a href={href} download>
                <Download />
                {label ?? t('analytics.csv')}
            </a>
        </Button>
    );
}

/* ------------------------------------------------------------------ tooltip */

type TooltipRow = {
    color: string;
    label: React.ReactNode;
    value: React.ReactNode;
    dashed?: boolean;
};

export function TooltipBox({
    title,
    rows,
}: {
    title: React.ReactNode;
    rows: TooltipRow[];
}) {
    return (
        <div className="flex min-w-40 flex-col gap-1.5 rounded-md border border-default bg-surface-raised px-3 py-2 shadow-md">
            <p className="text-label-sm text-primary">{title}</p>
            {rows.map((r, i) => (
                <div
                    key={i}
                    className="flex items-center justify-between gap-4"
                >
                    <LegendItem
                        color={r.color}
                        label={r.label}
                        dashed={r.dashed}
                    />
                    <span className="text-label-sm text-primary tabular">
                        {r.value}
                    </span>
                </div>
            ))}
        </div>
    );
}

/* ------------------------------------------------------------------ line chart */

export type LineSeries = {
    key: string;
    label: string;
    color: string;
    dashed?: boolean;
    width?: number;
};

export function LineTrend<T extends Record<string, unknown>>({
    data,
    xKey,
    series,
    xFormat,
    yFormat,
    tooltipTitle,
    references = [],
    height = 248,
    yMax,
}: {
    data: T[];
    xKey: keyof T & string;
    series: LineSeries[];
    xFormat: (v: string) => string;
    yFormat: (v: number) => string;
    tooltipTitle?: (row: T) => React.ReactNode;
    references?: { y: number; color: string; label?: string }[];
    height?: number;
    yMax?: number;
}) {
    const interval = Math.max(0, Math.ceil(data.length / 7) - 1);

    return (
        <div style={{ height }} className="w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
                <LineChart
                    data={data}
                    margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
                >
                    <CartesianGrid vertical={false} stroke={C.grid} />
                    <XAxis
                        dataKey={xKey as string}
                        tickFormatter={xFormat}
                        interval={interval}
                        tickLine={false}
                        axisLine={{ stroke: C.grid }}
                        tick={{ fill: C.axis, fontSize: 12 }}
                        tickMargin={8}
                    />
                    <YAxis
                        width={44}
                        tickFormatter={yFormat}
                        tickLine={false}
                        axisLine={false}
                        tick={{ fill: C.axis, fontSize: 12 }}
                        allowDecimals={false}
                        domain={[0, yMax ?? 'auto']}
                    />
                    {references.map((r) => (
                        <ReferenceLine
                            key={`${r.y}-${r.color}`}
                            y={r.y}
                            stroke={r.color}
                            strokeDasharray="4 4"
                            ifOverflow="extendDomain"
                        />
                    ))}
                    <RTooltip
                        cursor={{ stroke: C.grid }}
                        content={({ active, payload }) => {
                            if (!active || !payload?.length) {
                                return null;
                            }

                            const row = payload[0].payload as T;

                            return (
                                <TooltipBox
                                    title={
                                        tooltipTitle
                                            ? tooltipTitle(row)
                                            : xFormat(String(row[xKey]))
                                    }
                                    rows={series.map((s) => ({
                                        color: s.color,
                                        dashed: s.dashed,
                                        label: s.label,
                                        value:
                                            row[s.key] === null ||
                                            row[s.key] === undefined
                                                ? '—'
                                                : yFormat(Number(row[s.key])),
                                    }))}
                                />
                            );
                        }}
                    />
                    {series.map((s) => (
                        <Line
                            key={s.key}
                            dataKey={s.key}
                            type="monotone"
                            stroke={s.color}
                            strokeWidth={s.width ?? 2}
                            strokeDasharray={s.dashed ? '4 4' : undefined}
                            dot={false}
                            activeDot={{
                                r: 4,
                                strokeWidth: 2,
                                stroke: 'var(--bg-surface)',
                            }}
                            connectNulls={false}
                            isAnimationActive={false}
                        />
                    ))}
                </LineChart>
            </ResponsiveContainer>
        </div>
    );
}

/* ------------------------------------------------------------------ bar chart */

export type BarSeries = { key: string; label: string; color: string };

export function Bars<T extends Record<string, unknown>>({
    data,
    xKey,
    series,
    xFormat,
    yFormat,
    tooltipTitle,
    height = 220,
    stacked = true,
    cellColor,
}: {
    data: T[];
    xKey: keyof T & string;
    series: BarSeries[];
    xFormat: (v: string) => string;
    yFormat: (v: number) => string;
    tooltipTitle?: (row: T) => React.ReactNode;
    height?: number;
    stacked?: boolean;
    /** Override a bar's fill per row (e.g. understaffed hours). */
    cellColor?: (row: T, key: string) => string | undefined;
}) {
    return (
        <div style={{ height }} className="w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
                <BarChart
                    data={data}
                    margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
                    barCategoryGap="24%"
                >
                    <CartesianGrid vertical={false} stroke={C.grid} />
                    <XAxis
                        dataKey={xKey as string}
                        tickFormatter={xFormat}
                        tickLine={false}
                        axisLine={{ stroke: C.grid }}
                        tick={{ fill: C.axis, fontSize: 12 }}
                        tickMargin={8}
                        interval={data.length <= 8 ? 0 : 'preserveStartEnd'}
                    />
                    <YAxis
                        width={44}
                        tickFormatter={yFormat}
                        tickLine={false}
                        axisLine={false}
                        tick={{ fill: C.axis, fontSize: 12 }}
                        allowDecimals={false}
                    />
                    <RTooltip
                        cursor={{ fill: 'var(--bg-hover)' }}
                        content={({ active, payload }) => {
                            if (!active || !payload?.length) {
                                return null;
                            }

                            const row = payload[0].payload as T;

                            return (
                                <TooltipBox
                                    title={
                                        tooltipTitle
                                            ? tooltipTitle(row)
                                            : xFormat(String(row[xKey]))
                                    }
                                    rows={series.map((s) => ({
                                        color: s.color,
                                        label: s.label,
                                        value: yFormat(Number(row[s.key] ?? 0)),
                                    }))}
                                />
                            );
                        }}
                    />
                    {series.map((s, i) => (
                        <Bar
                            key={s.key}
                            dataKey={s.key}
                            stackId={stacked ? 'a' : undefined}
                            fill={s.color}
                            stroke="var(--bg-surface)"
                            strokeWidth={stacked && series.length > 1 ? 1 : 0}
                            radius={
                                !stacked || i === series.length - 1
                                    ? [4, 4, 0, 0]
                                    : 0
                            }
                            isAnimationActive={false}
                            maxBarSize={48}
                            shape={
                                cellColor
                                    ? (props: unknown) => {
                                          const p = props as {
                                              x: number;
                                              y: number;
                                              width: number;
                                              height: number;
                                              payload: T;
                                          };
                                          const fill =
                                              cellColor(p.payload, s.key) ??
                                              s.color;

                                          return (
                                              <rect
                                                  x={p.x}
                                                  y={p.y}
                                                  width={p.width}
                                                  height={Math.max(0, p.height)}
                                                  rx={3}
                                                  fill={fill}
                                              />
                                          );
                                      }
                                    : undefined
                            }
                        />
                    ))}
                </BarChart>
            </ResponsiveContainer>
        </div>
    );
}

/* ------------------------------------------------------------------ simple meters */

/** Label row + 10px track with a filled bar (funnel steps, reasons, features). */
export function MeterRow({
    label,
    value,
    sub,
    share,
    color = C.primary,
    logo,
}: {
    label: React.ReactNode;
    value: React.ReactNode;
    sub?: React.ReactNode;
    share: number | null;
    color?: string;
    logo?: React.ReactNode;
}) {
    return (
        <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-3 text-body-sm">
                <span className="flex min-w-0 items-center gap-2 text-primary">
                    {logo}
                    <span className="truncate">{label}</span>
                </span>
                <span className="flex shrink-0 items-baseline gap-2">
                    <span className="text-label text-primary tabular">
                        {value}
                    </span>
                    {sub ? (
                        <span className="text-caption text-tertiary tabular">
                            {sub}
                        </span>
                    ) : null}
                </span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-muted">
                <div
                    className="h-full rounded-full"
                    style={{
                        width: `${Math.max(0, Math.min(100, share ?? 0))}%`,
                        background: color,
                    }}
                />
            </div>
        </div>
    );
}

/** 100% stacked horizontal bar with 2px surface gaps (channel mix, status). */
export function ShareBar({
    parts,
    label,
}: {
    parts: { key: string; value: number; color: string; title: string }[];
    label: string;
}) {
    const total = parts.reduce((s, p) => s + p.value, 0);

    if (total <= 0) {
        return (
            <div
                className="h-3.5 rounded-full bg-muted"
                role="img"
                aria-label={label}
            />
        );
    }

    return (
        <div
            className="flex h-3.5 gap-0.5 overflow-hidden rounded-full"
            role="img"
            aria-label={label}
        >
            {parts
                .filter((p) => p.value > 0)
                .map((p) => (
                    <div
                        key={p.key}
                        title={p.title}
                        className="h-full first:rounded-s-full last:rounded-e-full"
                        style={{
                            width: `${(p.value / total) * 100}%`,
                            background: p.color,
                        }}
                    />
                ))}
        </div>
    );
}

/** 64×24 sparkline (no axes). Green when rising, red when falling. */
export function Sparkline({
    values,
    trend,
    width = 64,
    height = 24,
}: {
    values: number[];
    trend: 'up' | 'down' | 'flat';
    width?: number;
    height?: number;
}) {
    if (values.length < 2) {
        return <span className="text-caption text-tertiary">—</span>;
    }

    const max = Math.max(...values, 1);
    const step = width / (values.length - 1);
    const pts = values
        .map(
            (v, i) =>
                `${(i * step).toFixed(1)},${(height - 2 - (v / max) * (height - 4)).toFixed(1)}`,
        )
        .join(' ');
    const color =
        trend === 'up' ? C.success : trend === 'down' ? C.danger : C.previous;

    return (
        <svg width={width} height={height} aria-hidden className="shrink-0">
            <polyline
                points={pts}
                fill="none"
                stroke={color}
                strokeWidth="1.5"
                strokeLinejoin="round"
                strokeLinecap="round"
            />
        </svg>
    );
}

/** 64×6 bar for conversion columns. */
export function MiniBar({
    value,
    color = C.primary,
}: {
    value: number | null;
    color?: string;
}) {
    return (
        <span className="inline-block h-1.5 w-16 overflow-hidden rounded-full bg-muted align-middle">
            <span
                className="block h-full rounded-full"
                style={{
                    width: `${Math.max(0, Math.min(100, value ?? 0))}%`,
                    background: color,
                }}
            />
        </span>
    );
}

/* ------------------------------------------------------------------ heatmap */

const STEPS = [0, 0.08, 0.2, 0.4, 0.65, 0.9];

function level(v: number, max: number): number {
    if (v <= 0 || max <= 0) {
        return 0;
    }

    return Math.min(5, Math.max(1, Math.ceil((v / max) * 5)));
}

/** Day × hour grid, Saturday first; brand/primary at five opacity steps. */
export function Heatmap({
    data,
    weekdays,
}: {
    data: HeatmapData;
    weekdays: number[];
}) {
    const t = useT();
    const locale = useLocale();
    const byKey = new Map(data.cells.map((c) => [`${c.weekday}-${c.hour}`, c]));

    return (
        <div className="flex min-w-0 flex-col gap-2 overflow-x-auto">
            <div
                className="grid min-w-[640px] gap-[3px]"
                style={{
                    gridTemplateColumns: '40px repeat(24, minmax(0, 1fr))',
                }}
            >
                {weekdays.map((d) => (
                    <React.Fragment key={d}>
                        <span className="flex h-6 items-center text-caption text-secondary">
                            {weekdayName(d)}
                        </span>
                        {Array.from({ length: 24 }, (_, h) => {
                            const cell = byKey.get(`${d}-${h}`);
                            const avg = cell?.avg ?? 0;
                            const lv = level(avg, data.max);

                            return (
                                <Tooltip
                                    key={h}
                                    content={t(
                                        'analytics.overview.heatmap_tooltip',
                                        {
                                            day: weekdayName(d, true),
                                            hour: clockHour(h, locale),
                                            count: localizeDigits(
                                                String(
                                                    Math.round(avg * 10) / 10,
                                                ),
                                                locale,
                                            ),
                                        },
                                    )}
                                >
                                    <span
                                        className="block h-6 rounded-xs"
                                        style={{
                                            background:
                                                lv === 0
                                                    ? 'var(--bg-subtle)'
                                                    : `color-mix(in srgb, var(--brand-primary) ${STEPS[lv] * 100}%, transparent)`,
                                        }}
                                    />
                                </Tooltip>
                            );
                        })}
                    </React.Fragment>
                ))}
                <span />
                {Array.from({ length: 24 }, (_, h) => (
                    <span key={h} className="text-caption text-tertiary">
                        {h % 3 === 0 ? clockHour(h, locale) : ''}
                    </span>
                ))}
            </div>
            <div className="flex items-center justify-end gap-1.5 text-caption text-tertiary">
                <span>{t('analytics.legend.less')}</span>
                {STEPS.slice(1).map((s) => (
                    <span
                        key={s}
                        className="size-3 rounded-xs"
                        style={{
                            background: `color-mix(in srgb, var(--brand-primary) ${s * 100}%, transparent)`,
                        }}
                        aria-hidden
                    />
                ))}
                <span>{t('analytics.legend.more')}</span>
            </div>
        </div>
    );
}

/** Y-axis tick helper: compact numbers with the UI digits. */
export function axisNumber(v: number, locale: 'bn' | 'en'): string {
    return formatCompact(v, locale);
}
