import { Deferred, Head, Link, router } from '@inertiajs/react';
import {
    BarChart3,
    Clock,
    CreditCard,
    LayoutGrid,
    MessageCircle,
    Play,
    ShieldCheck,
    ShoppingBag,
    Sparkles,
    Upload,
    UsersRound,
    Video,
} from 'lucide-react';
import * as React from 'react';
import {
    Alert,
    Badge,
    Button,
    ChannelLogo,
    Checkbox,
    DateRangePicker,
    Dialog,
    DialogBody,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    EmptyState,
    ErrorState,
    RadioGroup,
    RadioGroupItem,
    SegmentedControl,
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
    Skeleton,
} from '@/components/ui';
import type { DateRange, DateRangePreset } from '@/components/ui';
import { AnalyticsContext, filterQuery } from '@/components/analytics/context';
import {
    channelLabel,
    channelMark,
    dayRange,
} from '@/components/analytics/format';
import { AiPerformance } from '@/components/analytics/sections/ai';
import { Conversations } from '@/components/analytics/sections/conversations';
import { Cost } from '@/components/analytics/sections/cost';
import { Overview } from '@/components/analytics/sections/overview';
import { Sales } from '@/components/analytics/sections/sales';
import { Team, TeamLocked } from '@/components/analytics/sections/team';
import type {
    AiData,
    ChannelKey,
    ConversationsData,
    CostData,
    Filters,
    OverviewData,
    Report,
    ReportError,
    SalesData,
    Section,
    TeamData,
} from '@/components/analytics/types';
import { CHANNELS, SECTIONS } from '@/components/analytics/types';
import { t as translate, useLocale, useT } from '@/i18n';
import { localizeDigits } from '@/lib/format';
import { cn } from '@/lib/utils';
import analytics from '@/routes/analytics';

type Props = {
    section: Section;
    filters: Filters;
    report?: Report | ReportError;
    can: { export: boolean; team: boolean };
    exportReports: string[];
    links: Record<'plans' | 'tutorials' | 'channels', string | null>;
};

const TAB_ICON: Record<Section, React.ReactNode> = {
    overview: <LayoutGrid />,
    conversations: <MessageCircle />,
    ai: <Sparkles />,
    sales: <ShoppingBag />,
    team: <UsersRound />,
    cost: <CreditCard />,
};

/**
 * Analytics — Figma 12 (Overview 35:5786 / Dark 35:7113, Conversations 36:37332, AI 36:65500, Sales 36:66281,
 * Team 37:14652, Cost 37:15467, No data 40:12018, Loading 40:12507, Error 40:12970, Export 40:13437,
 * Team locked 40:14036). `report` is deferred: the skeleton shows while it is computed.
 */
export default function AnalyticsPage({
    section,
    filters,
    report,
    can,
    links,
}: Props) {
    const t = useT();
    const [exportOpen, setExportOpen] = React.useState(false);

    const visit = React.useCallback(
        (next: Partial<Filters>, toSection: Section = section) => {
            const merged = { ...filters, ...next };
            router.get(
                analytics.show.url(toSection, { query: filterQuery(merged) }),
                {},
                { preserveScroll: true, preserveState: true },
            );
        },
        [filters, section],
    );

    const members =
        report && 'data' in report && report.section === 'team' && report.data
            ? (report.data as TeamData).members
            : [];

    return (
        <AnalyticsContext.Provider value={{ filters, canExport: can.export }}>
            <Head title={t('analytics.title')} />
            <div className="flex flex-col gap-6">
                <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
                    <div className="flex min-w-0 flex-col gap-1">
                        <h1 className="text-h2 text-primary">
                            {t('analytics.title')}
                        </h1>
                        <p className="text-body text-secondary">
                            {t('analytics.subtitle')}
                        </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                        {links.tutorials ? (
                            <Button asChild variant="ghost">
                                <Link href={links.tutorials}>
                                    <Play />
                                    {t('analytics.how_to_read')}
                                </Link>
                            </Button>
                        ) : null}
                        <Button
                            variant="secondary"
                            leadingIcon={<Upload />}
                            onClick={() => setExportOpen(true)}
                        >
                            {t('analytics.export_csv')}
                        </Button>
                    </div>
                </header>

                <nav
                    aria-label={t('analytics.title')}
                    className="scrollbar-none flex items-center gap-6 overflow-x-auto border-b border-default"
                >
                    {SECTIONS.map((s) => (
                        <Link
                            key={s}
                            href={analytics.show.url(s, {
                                query: filterQuery({
                                    ...filters,
                                    agent_id: null,
                                    preset:
                                        s === 'cost' ||
                                        filters.preset !== 'month'
                                            ? filters.preset
                                            : '30d',
                                }),
                            })}
                            preserveScroll
                            aria-current={s === section ? 'page' : undefined}
                            className={cn(
                                'relative inline-flex h-11 shrink-0 items-center gap-2 px-1 text-label-lg whitespace-nowrap text-secondary transition-colors outline-none [&_svg]:size-4',
                                'after:absolute after:inset-x-0 after:bottom-0 after:h-[3px] after:rounded-t-full hover:text-primary hover:after:bg-[var(--border-strong)] focus-visible:shadow-focus',
                                s === section &&
                                    'text-primary after:bg-brand hover:after:bg-brand',
                            )}
                        >
                            {TAB_ICON[s]}
                            {t(`analytics.tabs.${s}`)}
                            {s === 'team' && !can.team ? (
                                <Badge tone="brand" size="sm">
                                    {t('analytics.team.pro_badge')}
                                </Badge>
                            ) : null}
                        </Link>
                    ))}
                </nav>

                <FilterBar
                    filters={filters}
                    section={section}
                    members={members}
                    onChange={visit}
                />

                <Deferred
                    data="report"
                    fallback={<LoadingState days={filters.days} />}
                >
                    <ReportBody
                        report={report}
                        section={section}
                        can={can}
                        links={links}
                    />
                </Deferred>
            </div>

            <ExportDialog
                open={exportOpen}
                onOpenChange={setExportOpen}
                filters={filters}
                canExport={can.export}
            />
        </AnalyticsContext.Provider>
    );
}

AnalyticsPage.layout = () => ({
    breadcrumbs: [
        { title: translate('analytics.title'), href: analytics.index.url() },
    ],
    content: 'wide',
});

/* ------------------------------------------------------------------ report body */

function ReportBody({
    report,
    section,
    can,
    links,
}: {
    report?: Report | ReportError;
    section: Section;
    can: Props['can'];
    links: Props['links'];
}) {
    const t = useT();

    if (!report) {
        return <LoadingState days={30} />;
    }

    if ('error' in report) {
        return (
            <div className="flex flex-col gap-4">
                <Alert
                    type="error"
                    title={t('analytics.states.error_title')}
                    description={t('analytics.states.error_body')}
                    action={
                        <button
                            type="button"
                            className="hover:underline"
                            onClick={() => router.reload({ only: ['report'] })}
                        >
                            {t('analytics.states.reload')}
                        </button>
                    }
                />
                <div className="rounded-lg border border-default bg-surface shadow-xs">
                    <ErrorState
                        title={t('analytics.states.chart_error_title')}
                        description={t('analytics.states.chart_error_body')}
                        retryLabel={t('analytics.states.reload')}
                        onRetry={() => router.reload({ only: ['report'] })}
                        code={`${report.error.code} · ${report.error.request_id}`}
                    />
                </div>
            </div>
        );
    }

    if (report.locked || (section === 'team' && !can.team)) {
        return <TeamLocked upgradeHref={links.plans} plansHref={links.plans} />;
    }

    if (!report.data) {
        return <LoadingState days={report.period.days} />;
    }

    switch (report.section) {
        case 'overview': {
            const d = report.data as OverviewData;
            const empty =
                !d.kpis.conversations.value &&
                !d.kpis.chat_orders.value &&
                !d.funnel.comments;

            return empty ? (
                <NoDataState links={links} />
            ) : (
                <Overview data={d} />
            );
        }
        case 'conversations':
            return <Conversations data={report.data as ConversationsData} />;
        case 'ai':
            return <AiPerformance data={report.data as AiData} />;
        case 'sales':
            return <Sales data={report.data as SalesData} />;
        case 'team':
            return <Team data={report.data as TeamData} />;
        case 'cost':
            return <Cost data={report.data as CostData} />;
    }
}

/* ------------------------------------------------------------------ filters */

function ymd(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function parseYmd(s: string): Date {
    const [y, m, d] = s.split('-').map(Number);

    return new Date(y, m - 1, d);
}

function FilterBar({
    filters,
    section,
    members,
    onChange,
}: {
    filters: Filters;
    section: Section;
    members: { id: string; name: string }[];
    onChange: (f: Partial<Filters>) => void;
}) {
    const t = useT();
    const locale = useLocale();
    const [draft, setDraft] = React.useState<DateRange | undefined>({
        from: parseYmd(filters.from),
        to: parseYmd(filters.to),
    });
    const timer = React.useRef<number | undefined>(undefined);

    React.useEffect(() => {
        setDraft({ from: parseYmd(filters.from), to: parseYmd(filters.to) });
    }, [filters.from, filters.to]);

    React.useEffect(() => () => window.clearTimeout(timer.current), []);

    const days = (n: number): DateRange => {
        const to = new Date();
        const from = new Date();
        from.setDate(to.getDate() - (n - 1));

        return { from, to };
    };

    const presets: DateRangePreset[] = [
        {
            key: 'today',
            label: t('analytics.filters.presets.today'),
            range: () => days(1),
        },
        {
            key: '7d',
            label: t('analytics.filters.presets.7d'),
            range: () => days(7),
        },
        {
            key: '30d',
            label: t('analytics.filters.presets.30d'),
            range: () => days(30),
        },
        {
            key: '90d',
            label: t('analytics.filters.presets.90d'),
            range: () => days(90),
        },
        {
            key: 'month',
            label: t(
                section === 'cost'
                    ? 'analytics.filters.presets.billing'
                    : 'analytics.filters.presets.month',
            ),
            range: () => {
                const now = new Date();

                return {
                    from: new Date(now.getFullYear(), now.getMonth(), 1),
                    to: now,
                };
            },
        },
    ];

    const presetLabel =
        filters.preset === 'custom'
            ? t('analytics.filters.presets.custom')
            : (presets.find((p) => p.key === filters.preset)?.label ?? null);
    const active = filters.channels;
    const toggle = (c: ChannelKey) => {
        const next = active.includes(c)
            ? active.filter((x) => x !== c)
            : [...active, c];
        onChange({ channels: next.length === CHANNELS.length ? [] : next });
    };

    return (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-default bg-surface p-3">
            <DateRangePicker
                value={draft}
                presets={presets}
                presetLabel={presetLabel}
                onChange={(range, key) => {
                    setDraft(range);
                    window.clearTimeout(timer.current);

                    if (key) {
                        onChange({ preset: key });

                        return;
                    }

                    if (
                        range?.from &&
                        range.to &&
                        range.from.getTime() !== range.to.getTime()
                    ) {
                        const from = ymd(range.from);
                        const to = ymd(range.to);
                        timer.current = window.setTimeout(
                            () => onChange({ preset: 'custom', from, to }),
                            600,
                        );
                    }
                }}
            />
            <label className="inline-flex h-10 items-center rounded-md border border-default px-3">
                <Checkbox
                    checked={filters.compare}
                    onCheckedChange={(v) => onChange({ compare: v === true })}
                    label={t('analytics.filters.compare')}
                />
            </label>
            <span
                className="hidden h-6 w-px bg-[var(--border-default)] md:block"
                aria-hidden
            />
            <div
                role="group"
                aria-label={t('analytics.filters.channel_filter')}
                className="flex flex-wrap items-center gap-2"
            >
                <button
                    type="button"
                    aria-pressed={active.length === 0}
                    onClick={() => onChange({ channels: [] })}
                    className={cn(
                        'inline-flex h-7 items-center rounded-full border px-3 text-label outline-none focus-visible:shadow-focus',
                        active.length === 0
                            ? 'border-[var(--brand-primary)] bg-brand-subtle text-brand-text'
                            : 'border-default bg-surface text-secondary hover:bg-hover',
                    )}
                >
                    {t('analytics.filters.all_channels')}
                </button>
                {CHANNELS.map((c) => {
                    const on = active.includes(c);

                    return (
                        <button
                            key={c}
                            type="button"
                            aria-pressed={on}
                            onClick={() => toggle(c)}
                            className={cn(
                                'inline-flex h-7 items-center gap-1.5 rounded-full border ps-2 pe-3 text-label outline-none focus-visible:shadow-focus',
                                on
                                    ? 'border-[var(--brand-primary)] bg-brand-subtle text-brand-text'
                                    : 'border-default bg-surface text-primary hover:bg-hover',
                            )}
                        >
                            <ChannelLogo channel={channelMark(c)} size={16} />
                            {channelLabel(c)}
                        </button>
                    );
                })}
            </div>
            {section === 'team' && members.length ? (
                <Select
                    value={filters.agent_id ?? 'all'}
                    onValueChange={(v: string) =>
                        onChange({ agent_id: v === 'all' ? null : v })
                    }
                >
                    <SelectTrigger
                        aria-label={t('analytics.team.agent_select')}
                        leadingIcon={<UsersRound className="size-4" />}
                        className="w-56"
                    >
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">
                            {t('analytics.filters.agent', {
                                name: t('analytics.filters.all_agents', {
                                    count: localizeDigits(
                                        String(members.length),
                                        locale,
                                    ),
                                }),
                            })}
                        </SelectItem>
                        {members.map((m) => (
                            <SelectItem key={m.id} value={m.id}>
                                {t('analytics.filters.agent', { name: m.name })}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            ) : null}
        </div>
    );
}

/* ------------------------------------------------------------------ states */

function LoadingState({ days }: { days: number }) {
    const t = useT();

    return (
        <div
            className="flex flex-col gap-4"
            aria-busy="true"
            aria-live="polite"
        >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {Array.from({ length: 8 }, (_, i) => (
                    <div
                        key={i}
                        className="flex flex-col gap-3 rounded-lg border border-default bg-surface p-5 shadow-xs"
                    >
                        <Skeleton className="h-4 w-28" />
                        <Skeleton className="h-8 w-24" />
                        <Skeleton className="h-4 w-40" />
                    </div>
                ))}
            </div>
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
                <div className="flex flex-col gap-4 rounded-lg border border-default bg-surface p-5 shadow-xs xl:col-span-2">
                    <Skeleton className="h-5 w-40" />
                    <div className="flex h-56 items-end gap-2">
                        {[40, 65, 50, 80, 55, 70, 90, 60, 75, 45, 85, 68].map(
                            (h, i) => (
                                <Skeleton
                                    key={i}
                                    shape="block"
                                    className="flex-1 rounded-t-sm rounded-b-none"
                                    style={{ height: `${h}%` }}
                                />
                            ),
                        )}
                    </div>
                    <p className="flex items-center gap-2 text-body-sm text-secondary">
                        <Clock className="size-4" aria-hidden />
                        {t('analytics.states.loading', { days })}
                    </p>
                </div>
                <div className="flex flex-col gap-4 rounded-lg border border-default bg-surface p-5 shadow-xs">
                    <Skeleton className="h-5 w-32" />
                    <Skeleton className="h-3.5 w-full" />
                    {Array.from({ length: 5 }, (_, i) => (
                        <Skeleton key={i} className="h-5 w-full" />
                    ))}
                </div>
            </div>
        </div>
    );
}

function NoDataState({ links }: { links: Props['links'] }) {
    const t = useT();
    const steps = [
        {
            icon: <MessageCircle />,
            title: t('analytics.states.step_page'),
            body: t('analytics.states.step_page_body'),
        },
        {
            icon: <Clock />,
            title: t('analytics.states.step_chat'),
            body: t('analytics.states.step_chat_body'),
        },
        {
            icon: <Video />,
            title: t('analytics.states.step_video'),
            body: t('analytics.states.step_video_body'),
        },
    ];

    return (
        <div className="flex flex-col gap-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {[
                    'conversations',
                    'ai_resolution',
                    'chat_orders',
                    'chat_revenue',
                ].map((k) => (
                    <div
                        key={k}
                        className="flex flex-col gap-3 rounded-lg border border-dashed border-default bg-surface p-5"
                    >
                        <span className="text-label text-secondary">
                            {t(`analytics.kpi.${k}`)}
                        </span>
                        <span className="text-h2 text-tertiary">—</span>
                        <span className="text-caption text-tertiary">
                            {t('analytics.kpi.no_data')}
                        </span>
                    </div>
                ))}
            </div>
            <div className="rounded-lg border border-default bg-surface shadow-xs">
                <EmptyState
                    tone="brand"
                    icon={<BarChart3 />}
                    title={t('analytics.states.empty_title')}
                    description={t('analytics.states.empty_body')}
                    actions={
                        <>
                            {links.channels ? (
                                <Button asChild>
                                    <Link href={links.channels}>
                                        {t('analytics.states.connect_channel')}
                                    </Link>
                                </Button>
                            ) : null}
                            {links.tutorials ? (
                                <Button asChild variant="secondary">
                                    <Link href={links.tutorials}>
                                        <Play />
                                        {t('analytics.states.watch_video')}
                                    </Link>
                                </Button>
                            ) : null}
                        </>
                    }
                >
                    <div className="mt-2 grid w-full max-w-2xl grid-cols-1 gap-3 sm:grid-cols-3">
                        {steps.map((s) => (
                            <div
                                key={s.title}
                                className="flex items-center gap-3 rounded-md bg-subtle p-3 text-start"
                            >
                                <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-surface text-brand-text [&_svg]:size-4">
                                    {s.icon}
                                </span>
                                <span className="flex min-w-0 flex-col">
                                    <span className="text-label text-primary">
                                        {s.title}
                                    </span>
                                    <span className="text-caption text-secondary">
                                        {s.body}
                                    </span>
                                </span>
                            </div>
                        ))}
                    </div>
                </EmptyState>
            </div>
        </div>
    );
}

/* ------------------------------------------------------------------ export dialog */

const EXPORT_CHOICES = ['conversations', 'sales', 'team', 'ai_usage'] as const;

function ExportDialog({
    open,
    onOpenChange,
    filters,
    canExport,
}: {
    open: boolean;
    onOpenChange: (v: boolean) => void;
    filters: Filters;
    canExport: boolean;
}) {
    const t = useT();
    const locale = useLocale();
    const [report, setReport] =
        React.useState<(typeof EXPORT_CHOICES)[number]>('conversations');
    const [format, setFormat] = React.useState<'csv'>('csv');
    const [applyChannels, setApplyChannels] = React.useState(true);
    const href = analytics.export.url({
        query: filterQuery(
            { ...filters, channels: applyChannels ? filters.channels : [] },
            { report },
        ),
    });
    const channelsText = filters.channels.length
        ? filters.channels.map((c) => channelLabel(c)).join(', ')
        : t('analytics.filters.all_channels');

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent size="md" closeLabel={t('core.common.close')}>
                <DialogHeader>
                    <DialogTitle>{t('analytics.export.title')}</DialogTitle>
                    <DialogDescription>
                        {t('analytics.export.subtitle')}
                    </DialogDescription>
                </DialogHeader>
                <DialogBody className="flex flex-col gap-5">
                    {!canExport ? (
                        <Alert
                            type="warning"
                            description={t('analytics.export.locked')}
                        />
                    ) : null}
                    <div className="flex flex-col gap-2">
                        <span className="text-label text-primary">
                            {t('analytics.export.range')}
                        </span>
                        <span className="inline-flex h-10 items-center rounded-md border border-default bg-subtle px-3 text-label-lg text-primary tabular">
                            {dayRange(filters.from, filters.to, locale)}{' '}
                            {localizeDigits(filters.to.slice(0, 4), locale)}
                        </span>
                    </div>
                    <div className="flex flex-col gap-2">
                        <span className="text-label text-primary">
                            {t('analytics.export.which')}
                        </span>
                        <RadioGroup
                            value={report}
                            onValueChange={(v) =>
                                setReport(v as (typeof EXPORT_CHOICES)[number])
                            }
                            className="flex flex-col gap-2"
                        >
                            {EXPORT_CHOICES.map((r) => (
                                <div
                                    key={r}
                                    className={cn(
                                        'rounded-md border p-3',
                                        report === r
                                            ? 'border-[var(--brand-primary)] bg-brand-subtle'
                                            : 'border-default',
                                    )}
                                >
                                    <RadioGroupItem
                                        value={r}
                                        label={t(
                                            `analytics.export.reports.${r}.title`,
                                        )}
                                        description={t(
                                            `analytics.export.reports.${r}.body`,
                                        )}
                                    />
                                </div>
                            ))}
                        </RadioGroup>
                    </div>
                    <div className="flex flex-col gap-2">
                        <span className="text-label text-primary">
                            {t('analytics.export.format')}
                        </span>
                        <div className="flex items-center gap-3">
                            <SegmentedControl
                                label={t('analytics.export.format')}
                                value={format}
                                onValueChange={setFormat}
                                options={[
                                    { value: 'csv', label: t('analytics.csv') },
                                ]}
                            />
                            <span className="text-caption text-tertiary">
                                {t('analytics.export.xlsx_soon')}
                            </span>
                        </div>
                    </div>
                    <Checkbox
                        checked={applyChannels}
                        onCheckedChange={(v) => setApplyChannels(v === true)}
                        label={t('analytics.export.apply_channels', {
                            channels: channelsText,
                        })}
                    />
                    <p className="flex items-center gap-2 rounded-md bg-subtle px-3 py-2 text-body-sm text-secondary">
                        <ShieldCheck className="size-4 shrink-0" aria-hidden />
                        {t('analytics.export.pii_note')}
                    </p>
                </DialogBody>
                <DialogFooter>
                    <DialogClose asChild>
                        <Button variant="secondary">
                            {t('core.common.cancel')}
                        </Button>
                    </DialogClose>
                    {canExport ? (
                        <Button asChild>
                            <a
                                href={href}
                                download
                                onClick={() => onOpenChange(false)}
                            >
                                <Upload />
                                {t('analytics.export.submit')}
                            </a>
                        </Button>
                    ) : (
                        <Button disabled leadingIcon={<Upload />}>
                            {t('analytics.export.submit')}
                        </Button>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
