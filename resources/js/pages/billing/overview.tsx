import { Head, Link } from '@inertiajs/react';
import {
    AlertTriangle,
    Bell,
    BookOpen,
    Clock,
    FileText,
    Instagram,
    Mic,
    MessageCircle,
    MessageSquare,
    Package,
    Pencil,
    PlayCircle,
    Plus,
    Sparkles,
    UsersRound,
    Facebook,
} from 'lucide-react';
import * as React from 'react';
import type {
    BillingSummary,
    Invoice,
    Pack,
    Payment,
} from '@/components/billing/types';
import {
    BillingTabs,
    billingLayout,
    InfoColumn,
    MethodLogo,
    PaymentStatusBadge,
    SubscriptionBadge,
} from '@/components/billing/ui';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { Progress } from '@/components/ui/progress';
import {
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { useT } from '@/i18n';
import { formatBDT, formatDate, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
    checkout,
    plans as plansRoute,
    topUp,
    whatsappFees,
} from '@/routes/billing';
import {
    index as invoicesIndex,
    show as invoiceShow,
} from '@/routes/billing/invoices';

type Overview = {
    daily: { day: string; count: number; forecast: boolean }[];
    average: number;
    peak: number;
    peak_day: string | null;
    forecast_total: number;
    cycle_day: number;
    cycle_days: number;
    month_spend: { plan_minor: number; topup_minor: number };
    wa_free: { used: number; limit: number };
};

type Props = {
    summary: BillingSummary;
    overview: Overview;
    invoices: { data: Invoice[] } | Invoice[];
    packs: Pack[];
    pending_payment: Payment | null;
    last_failed_payment: Payment | null;
};

const METER_ICONS: Record<
    string,
    React.ComponentType<{ className?: string }>
> = {
    ai_replies: Sparkles,
    fb_pages: Facebook,
    ig_accounts: Instagram,
    wa_numbers: MessageSquare,
    seats: UsersRound,
    products: Package,
    knowledge_files: BookOpen,
    voice_notes: Mic,
};

/** Billing overview — Figma 33:31089 (light) / 33:31936 (dark), mobile 34:142558. */
export default function BillingOverview({
    summary,
    overview,
    invoices,
    packs,
    pending_payment,
    last_failed_payment,
}: Props) {
    const t = useT();
    const sub = summary.subscription;
    const plan = summary.plan;
    const invoiceList = Array.isArray(invoices) ? invoices : invoices.data;

    return (
        <div className="flex flex-col gap-6">
            <Head title={t('billing.title')} />
            <PageHeader
                title={t('billing.title')}
                description={t('billing.description')}
                actions={
                    <>
                        <Button
                            asChild
                            variant="secondary"
                            leadingIcon={<FileText />}
                        >
                            <Link href={invoicesIndex.url()}>
                                {t('billing.actions.invoices')}
                            </Link>
                        </Button>
                        <Button asChild leadingIcon={<Plus />}>
                            <Link href={topUp.url()}>
                                {t('billing.actions.topup')}
                            </Link>
                        </Button>
                    </>
                }
            >
                <BillingTabs />
            </PageHeader>

            <StatusBanners
                summary={summary}
                pending={pending_payment}
                failed={last_failed_payment}
            />

            <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
                <CurrentPlanCard summary={summary} />
                <CreditsCard credits={summary.credits} packs={packs} />
            </div>

            <UsageCard summary={summary} overview={overview} />

            <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
                <DailyChart overview={overview} quota={sub.ai_replies_quota} />
                <InsightCard
                    overview={overview}
                    quota={sub.ai_replies_quota + summary.credits}
                />
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
                <WhatsAppCard
                    used={overview.wa_free.used}
                    limit={overview.wa_free.limit}
                />
                <CostCard
                    planName={plan?.name ?? sub.plan_key}
                    spend={overview.month_spend}
                />
                <MethodCard
                    label={sub.last_payment_label}
                    method={sub.last_payment_method}
                />
            </div>

            <section className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-3">
                    <h2 className="text-h4 text-primary">
                        {t('billing.overview.recent_invoices')}
                    </h2>
                    <Link
                        href={invoicesIndex.url()}
                        className="text-label text-link hover:underline"
                    >
                        {t('billing.actions.view_all')}
                    </Link>
                </div>
                {invoiceList.length === 0 ? (
                    <Card>
                        <EmptyState
                            icon={<FileText />}
                            title={t('billing.invoices.empty_title')}
                            description={t('billing.invoices.empty_body')}
                            size="sm"
                        />
                    </Card>
                ) : (
                    <TableContainer>
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>
                                        {t('billing.invoices.number')}
                                    </TableHead>
                                    <TableHead>
                                        {t('billing.invoices.details')}
                                    </TableHead>
                                    <TableHead className="hidden md:table-cell">
                                        {t('billing.invoices.date')}
                                    </TableHead>
                                    <TableHead className="hidden md:table-cell">
                                        {t('billing.invoices.method')}
                                    </TableHead>
                                    <TableHead align="end">
                                        {t('billing.invoices.amount')}
                                    </TableHead>
                                    <TableHead>
                                        {t('billing.invoices.status')}
                                    </TableHead>
                                    <TableHead className="w-10">
                                        <span className="sr-only">
                                            {t('billing.invoices.download')}
                                        </span>
                                    </TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {invoiceList.map((inv) => (
                                    <TableRow key={inv.id}>
                                        <TableCell className="font-mono text-body-sm whitespace-nowrap">
                                            {inv.number}
                                        </TableCell>
                                        <TableCell className="max-w-[18rem] truncate">
                                            {inv.description}
                                        </TableCell>
                                        <TableCell className="hidden md:table-cell">
                                            {formatDate(inv.issued_at)}
                                        </TableCell>
                                        <TableCell className="hidden md:table-cell">
                                            {inv.payment?.payer_label ?? '—'}
                                        </TableCell>
                                        <TableCell
                                            align="end"
                                            className="tabular"
                                        >
                                            {formatBDT(inv.total_minor)}
                                        </TableCell>
                                        <TableCell>
                                            <PaymentStatusBadge
                                                status={inv.status}
                                            />
                                        </TableCell>
                                        <TableCell>
                                            <Link
                                                href={invoiceShow.url(inv.id)}
                                                className="inline-flex text-secondary hover:text-primary"
                                                aria-label={t(
                                                    'billing.invoices.download',
                                                )}
                                            >
                                                <FileText className="size-4" />
                                            </Link>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </TableContainer>
                )}
            </section>
        </div>
    );
}

function StatusBanners({
    summary,
    pending,
    failed,
}: {
    summary: BillingSummary;
    pending: Payment | null;
    failed: Payment | null;
}) {
    const t = useT();
    const sub = summary.subscription;
    const items: React.ReactNode[] = [];

    if (pending) {
        items.push(
            <Alert
                key="pending"
                type="info"
                icon={<Clock />}
                title={t('billing.banners.pending_title')}
                description={t('billing.banners.pending_body', {
                    trx: pending.gateway_trx_id ?? pending.tran_id,
                })}
            />,
        );
    }

    if (failed) {
        items.push(
            <Alert
                key="failed"
                type="error"
                title={t('billing.banners.failed_title')}
                description={t('billing.banners.failed_body', {
                    method: t(`billing.methods.${failed.method ?? 'manual'}`),
                })}
                action={
                    <Button asChild size="sm" variant="secondary">
                        <Link
                            href={checkout.url({
                                query:
                                    failed.purpose === 'plan'
                                        ? { plan: failed.plan_key ?? 'growth' }
                                        : { credits: failed.credits ?? 2500 },
                            })}
                        >
                            {t('billing.actions.retry')}
                        </Link>
                    </Button>
                }
            />,
        );
    }

    if (sub.status === 'grace') {
        items.push(
            <Alert
                key="grace"
                type="warning"
                icon={<AlertTriangle />}
                title={t('billing.banners.grace_title', {
                    days: sub.days_left,
                })}
                description={t('billing.banners.grace_body', {
                    date: sub.grace_ends_at
                        ? formatDate(sub.grace_ends_at)
                        : '',
                })}
                action={
                    <Button asChild size="sm">
                        <Link
                            href={checkout.url({
                                query: { plan: sub.plan_key },
                            })}
                        >
                            {t('billing.actions.renew_now')}
                        </Link>
                    </Button>
                }
            />,
        );
    } else if (
        !summary.ai_active ||
        (summary.ai_replies_remaining !== null &&
            summary.ai_replies_remaining <= 0)
    ) {
        items.push(
            <Alert
                key="exhausted"
                type="error"
                title={t('billing.banners.usage100_title')}
                description={t('billing.banners.usage100_body')}
                action={
                    <Button asChild size="sm">
                        <Link href={topUp.url()}>
                            {t('billing.actions.topup')}
                        </Link>
                    </Button>
                }
            />,
        );
    } else if (summary.usage_percent >= 80) {
        items.push(
            <Alert
                key="usage80"
                type="warning"
                title={t('billing.banners.usage80_title', {
                    percent: summary.usage_percent,
                })}
                description={t('billing.banners.usage80_body')}
            />,
        );
    }

    if (sub.status === 'trialing') {
        items.push(
            <Alert
                key="trial"
                type="info"
                title={t('billing.banners.trial_title', {
                    days: sub.days_left,
                })}
                description={t('billing.banners.trial_body', {
                    quota: sub.ai_replies_quota,
                })}
                action={
                    <Button asChild size="sm" variant="secondary">
                        <Link href={plansRoute.url()}>
                            {t('billing.actions.change_plan')}
                        </Link>
                    </Button>
                }
            />,
        );
    } else if (sub.status === 'free') {
        items.push(
            <Alert
                key="free"
                type="info"
                title={t('billing.banners.free_title')}
                description={t('billing.banners.free_body')}
                action={
                    <Button asChild size="sm">
                        <Link href={plansRoute.url()}>
                            {t('billing.actions.upgrade')}
                        </Link>
                    </Button>
                }
            />,
        );
    }

    return items.length ? (
        <div className="flex flex-col gap-3">{items}</div>
    ) : null;
}

function CurrentPlanCard({ summary }: { summary: BillingSummary }) {
    const t = useT();
    const sub = summary.subscription;
    const plan = summary.plan;
    const endDate =
        sub.status === 'trialing'
            ? sub.trial_ends_at
            : sub.status === 'grace'
              ? sub.grace_ends_at
              : (sub.ends_at ?? sub.current_period_end);
    const endLabel =
        sub.status === 'trialing'
            ? 'trial_ends'
            : sub.status === 'grace'
              ? 'grace_ends'
              : sub.status === 'free'
                ? 'cycle_ends'
                : 'renewal_date';
    const details = sub.billing_details;

    return (
        <Card className="gap-5 self-start p-6 shadow-sm">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex min-w-0 flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                        <SubscriptionBadge status={sub.status} />
                        <Badge size="sm">
                            {t(
                                sub.billing_cycle === 'annual'
                                    ? 'billing.overview.pass_annual'
                                    : 'billing.overview.pass_30',
                            )}
                        </Badge>
                    </div>
                    <div className="flex flex-wrap items-baseline gap-x-2">
                        <h2 className="text-h3 text-primary">
                            {t('billing.overview.plan_name', {
                                plan: plan?.name ?? sub.plan_key,
                            })}
                        </h2>
                        {plan ? (
                            <span className="text-body text-secondary tabular">
                                {t('billing.overview.price_line', {
                                    price: formatBDT(plan.price_minor),
                                })}
                            </span>
                        ) : null}
                    </div>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                    <Button asChild variant="secondary">
                        <Link href={plansRoute.url()}>
                            {t('billing.actions.change_plan')}
                        </Link>
                    </Button>
                    {sub.plan_key !== 'free' ? (
                        <Button asChild>
                            <Link
                                href={checkout.url({
                                    query: {
                                        plan: sub.plan_key,
                                        cycle: sub.billing_cycle,
                                    },
                                })}
                            >
                                {t('billing.actions.renew_now')}
                            </Link>
                        </Button>
                    ) : (
                        <Button asChild>
                            <Link href={plansRoute.url()}>
                                {t('billing.actions.upgrade')}
                            </Link>
                        </Button>
                    )}
                </div>
            </div>

            <div className="grid grid-cols-2 gap-x-6 gap-y-4 lg:grid-cols-4">
                <InfoColumn
                    label={t(`billing.overview.${endLabel}`)}
                    value={endDate ? formatDate(endDate) : '—'}
                    sub={t('billing.overview.days_left_no_auto', {
                        days: sub.days_left,
                    })}
                />
                <InfoColumn
                    label={t('billing.overview.last_payment')}
                    value={
                        sub.last_payment_label ??
                        t('billing.overview.no_payment')
                    }
                    sub={
                        sub.last_payment_method
                            ? t(`billing.methods.${sub.last_payment_method}`)
                            : undefined
                    }
                />
                <InfoColumn
                    label={t('billing.overview.if_annual')}
                    value={
                        plan?.annual_price_minor
                            ? t('billing.overview.per_year', {
                                  price: formatBDT(plan.annual_price_minor),
                              })
                            : '—'
                    }
                    sub={
                        plan?.annual_price_minor
                            ? t('billing.overview.ten_for_twelve')
                            : undefined
                    }
                />
                <InfoColumn
                    label={t('billing.overview.billing_email')}
                    value={details.email ?? '—'}
                    sub={
                        details.bin
                            ? t('billing.overview.bin', { bin: details.bin })
                            : undefined
                    }
                />
            </div>

            <p className="flex items-start gap-2 rounded-md bg-subtle px-3 py-2.5 text-body-sm text-secondary">
                <Bell className="mt-0.5 size-4 shrink-0" aria-hidden />
                {t('billing.overview.reminder_note')}
            </p>
        </Card>
    );
}

function CreditsCard({ credits, packs }: { credits: number; packs: Pack[] }) {
    const t = useT();
    const [selected, setSelected] = React.useState(
        packs.find((p) => p.badge === 'popular')?.credits ?? packs[0]?.credits,
    );

    return (
        <Card className="gap-4 p-6 shadow-sm">
            <div className="flex items-center justify-between gap-2">
                <h2 className="text-title text-primary">
                    {t('billing.overview.credits_title')}
                </h2>
                <Badge tone="success" size="sm">
                    {t('billing.overview.no_expiry')}
                </Badge>
            </div>
            <div className="flex flex-col gap-1">
                <p className="flex items-baseline gap-2">
                    <span className="text-[30px] leading-9 font-semibold text-primary tabular">
                        {formatNumber(credits)}
                    </span>
                    <span className="text-body-sm text-secondary">
                        {t('billing.overview.credits_unit')}
                    </span>
                </p>
                <p className="text-caption text-secondary">
                    {t('billing.overview.credits_note')}
                </p>
            </div>
            <div
                className="flex flex-col gap-2"
                role="radiogroup"
                aria-label={t('billing.checkout.step_pack')}
            >
                {packs.map((p) => {
                    const active = p.credits === selected;

                    return (
                        <button
                            key={p.credits}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => setSelected(p.credits)}
                            className={cn(
                                'flex items-center justify-between gap-3 rounded-md border px-3 py-2.5 text-start transition-colors',
                                active
                                    ? 'border-brand bg-brand-subtle'
                                    : 'border-default hover:bg-hover',
                            )}
                        >
                            <span className="flex flex-col">
                                <span className="text-label text-primary">
                                    {t('billing.overview.pack_replies', {
                                        count: formatNumber(p.credits),
                                    })}
                                </span>
                                <span className="text-caption text-secondary">
                                    {t('billing.overview.per_reply', {
                                        price: formatBDT(p.per_reply_minor),
                                    })}
                                    {p.badge === 'popular'
                                        ? ` · ${t('billing.overview.popular')}`
                                        : ''}
                                </span>
                            </span>
                            <span className="text-label-lg text-primary tabular">
                                {formatBDT(p.price_minor)}
                            </span>
                        </button>
                    );
                })}
            </div>
            <Button asChild variant="secondary" block leadingIcon={<Plus />}>
                <Link href={topUp.url({ query: { credits: selected } })}>
                    {t('billing.actions.do_topup')}
                </Link>
            </Button>
        </Card>
    );
}

function UsageCard({
    summary,
    overview,
}: {
    summary: BillingSummary;
    overview: Overview;
}) {
    const t = useT();
    const sub = summary.subscription;
    const forecastOver =
        overview.forecast_total > sub.ai_replies_quota + summary.credits;
    const keys = [
        'ai_replies',
        'fb_pages',
        'ig_accounts',
        'wa_numbers',
        'seats',
        'products',
        'knowledge_files',
    ] as const;

    return (
        <Card className="gap-5 p-6 shadow-sm">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex flex-col gap-1">
                    <h2 className="text-h4 text-primary">
                        {t('billing.overview.usage_title')}
                    </h2>
                    <p className="text-caption text-secondary">
                        {t('billing.overview.usage_period', {
                            from: formatDate(
                                sub.current_period_start,
                                undefined,
                                { withYear: false },
                            ),
                            to: formatDate(sub.current_period_end),
                            day: overview.cycle_day,
                            days: overview.cycle_days,
                        })}
                    </p>
                </div>
                <p
                    className={cn(
                        'flex items-center gap-1.5 text-caption',
                        forecastOver ? 'text-warning-text' : 'text-secondary',
                    )}
                >
                    <Sparkles className="size-4 text-accent" aria-hidden />
                    {t('billing.overview.forecast', {
                        count: formatNumber(
                            Math.round(overview.forecast_total),
                        ),
                        verdict: t(
                            forecastOver
                                ? 'billing.overview.forecast_over'
                                : 'billing.overview.forecast_within',
                        ),
                    })}
                </p>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
                {keys.map((key) => {
                    const u = summary.usage[key] ?? { used: 0, limit: 0 };

                    return (
                        <Meter
                            key={key}
                            meter={key}
                            used={u.used}
                            limit={u.limit}
                            aiPaused={
                                key === 'ai_replies' && !summary.ai_active
                            }
                        />
                    );
                })}
                <Meter
                    meter="voice_notes"
                    used={summary.voice_notes}
                    limit={undefined}
                />
            </div>
        </Card>
    );
}

function Meter({
    meter,
    used,
    limit,
    aiPaused,
}: {
    meter: string;
    used: number;
    limit: number | null | undefined;
    aiPaused?: boolean;
}) {
    const t = useT();
    const Icon = METER_ICONS[meter] ?? Sparkles;
    const pct = limit ? Math.min(100, Math.round((used / limit) * 100)) : 0;
    const tone =
        limit === 0
            ? 'brand'
            : pct >= 100
              ? 'danger'
              : pct >= 80
                ? 'warning'
                : 'brand';
    const note =
        meter === 'ai_replies'
            ? aiPaused
                ? t('billing.overview.meter_notes.ai_replies_paused')
                : t('billing.overview.meter_notes.ai_replies', { percent: pct })
            : t(`billing.overview.meter_notes.${meter}`);

    return (
        <div className="flex flex-col gap-2 rounded-md border border-subtle p-4">
            <span className="flex items-center gap-2 text-[13px] leading-5 font-medium text-secondary">
                <Icon className="size-4" aria-hidden />
                {t(`billing.overview.meters.${meter}`)}
            </span>
            <span className="text-h4 text-primary tabular">
                {formatNumber(used)}
                {limit === null ? (
                    <span className="text-body-sm text-secondary">
                        {' '}
                        / {t('billing.overview.unlimited')}
                    </span>
                ) : limit !== undefined ? (
                    ` / ${formatNumber(limit)}`
                ) : null}
            </span>
            {limit === undefined ? (
                <Progress
                    value={0}
                    aria-label={t(`billing.overview.meters.${meter}`)}
                />
            ) : (
                <Progress
                    value={limit === null ? 0 : pct}
                    tone={tone}
                    aria-label={t(`billing.overview.meters.${meter}`)}
                />
            )}
            <span
                className={cn(
                    'text-caption',
                    aiPaused || (limit === 0 && meter !== 'voice_notes')
                        ? 'text-danger-text'
                        : 'text-secondary',
                )}
            >
                {limit === 0 ? t('billing.overview.not_included') : note}
            </span>
        </div>
    );
}

function DailyChart({
    overview,
    quota,
}: {
    overview: Overview;
    quota: number;
}) {
    const t = useT();
    const max = Math.max(
        1,
        ...overview.daily.map((d) => d.count),
        Math.round(quota / Math.max(1, overview.cycle_days)),
    );
    const n = overview.daily.length;
    const ticks = n
        ? [
              0,
              Math.floor(n / 4),
              Math.floor(n / 2),
              Math.floor((3 * n) / 4),
              n - 1,
          ]
        : [];
    const todayIndex = overview.daily.findIndex((d) => d.forecast) - 1;

    return (
        <Card className="gap-4 p-6 shadow-sm">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex flex-col gap-1">
                    <h2 className="text-h4 text-primary">
                        {t('billing.overview.daily_title')}
                    </h2>
                    <p className="text-caption text-secondary">
                        {t('billing.overview.daily_subtitle', {
                            avg: formatNumber(overview.average),
                            peak: `${formatNumber(overview.peak)}${overview.peak_day ? ` (${formatDate(overview.peak_day, undefined, { withYear: false })})` : ''}`,
                        })}
                    </p>
                </div>
                <div className="flex items-center gap-4 text-caption text-secondary">
                    <span className="flex items-center gap-1.5">
                        <span
                            className="size-2 rounded-full bg-brand"
                            aria-hidden
                        />
                        {t('billing.overview.actual')}
                    </span>
                    <span className="flex items-center gap-1.5">
                        <span
                            className="size-2 rounded-full bg-brand-subtle"
                            aria-hidden
                        />
                        {t('billing.overview.forecast_legend')}
                    </span>
                </div>
            </div>
            <div
                className="flex h-40 items-end gap-1"
                role="img"
                aria-label={t('billing.overview.daily_title')}
            >
                {overview.daily.map((d) => (
                    <div
                        key={d.day}
                        className={cn(
                            'min-w-0 flex-1 rounded-t-sm',
                            d.forecast ? 'bg-brand-subtle' : 'bg-brand',
                        )}
                        style={{
                            height: `${Math.max(2, Math.round((d.count / max) * 100))}%`,
                        }}
                        title={`${formatDate(d.day, undefined, { withYear: false })}: ${formatNumber(d.count)}`}
                    />
                ))}
            </div>
            <div className="relative h-4 text-caption text-tertiary">
                {ticks.map((i) =>
                    overview.daily[i] ? (
                        <span
                            key={i}
                            className="absolute -translate-x-1/2 whitespace-nowrap first:translate-x-0 last:-translate-x-full"
                            style={{
                                left: `${(i / Math.max(1, n - 1)) * 100}%`,
                            }}
                        >
                            {formatDate(overview.daily[i].day, undefined, {
                                withYear: false,
                            })}
                            {i === todayIndex
                                ? ` ${t('billing.overview.today')}`
                                : ''}
                        </span>
                    ) : null,
                )}
            </div>
        </Card>
    );
}

function InsightCard({
    overview,
    quota,
}: {
    overview: Overview;
    quota: number;
}) {
    const t = useT();
    const over = overview.forecast_total > quota;

    return (
        <Card className="gap-4 border-accent-subtle bg-accent-subtle/40 p-6">
            <h2 className="flex items-center gap-2 text-label-lg text-accent-text">
                <Sparkles className="size-4" aria-hidden />
                {t('billing.overview.insight_title')}
            </h2>
            <p className="text-body-sm text-primary">
                {t(
                    over
                        ? 'billing.overview.insight_over'
                        : 'billing.overview.insight_within',
                    {
                        count: formatNumber(
                            Math.round(overview.forecast_total),
                        ),
                    },
                )}
            </p>
            <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-0.5 rounded-md bg-surface px-3 py-2">
                    <span className="text-caption text-secondary">
                        {t('billing.overview.insight_saving')}
                    </span>
                    <span className="text-label text-primary tabular">
                        {t('billing.overview.insight_saving_value', {
                            count: formatNumber(
                                Math.round(overview.average * 30 * 0.34),
                            ),
                        })}
                    </span>
                </div>
                <div className="flex flex-col gap-0.5 rounded-md bg-surface px-3 py-2">
                    <span className="text-caption text-secondary">
                        {t('billing.overview.insight_tip')}
                    </span>
                    <span className="text-label text-primary">
                        {t('billing.overview.insight_tip_value')}
                    </span>
                </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
                <Button
                    asChild
                    size="sm"
                    variant="secondary"
                    leadingIcon={<Sparkles />}
                >
                    <Link href="/ai/knowledge">
                        {t('billing.actions.see_suggestions', { count: 12 })}
                    </Link>
                </Button>
                <Link
                    href="/tutorials"
                    className="inline-flex items-center gap-1 text-label-sm text-link hover:underline"
                >
                    <PlayCircle className="size-4" aria-hidden />
                    {t('billing.actions.watch_video')}
                </Link>
            </div>
        </Card>
    );
}

function WhatsAppCard({ used, limit }: { used: number; limit: number }) {
    const t = useT();
    const left = Math.max(0, limit - used);
    const pct = Math.min(100, Math.round((used / Math.max(1, limit)) * 100));

    return (
        <Card className="gap-3 p-5 shadow-sm">
            <div className="flex items-start gap-2">
                <MessageCircle
                    className="mt-0.5 size-5 text-success"
                    aria-hidden
                />
                <h2 className="text-label-lg text-primary">
                    {t('billing.overview.wa_service')}
                </h2>
            </div>
            <div className="flex items-center justify-between text-caption text-secondary tabular">
                <span>{t('billing.tabs.whatsapp')}</span>
                <span>
                    {formatNumber(used)} / {formatNumber(limit)}
                </span>
            </div>
            <Progress
                value={pct}
                tone={pct >= 100 ? 'danger' : 'warning'}
                aria-label={t('billing.overview.wa_service')}
            />
            <p className="text-caption text-secondary">
                {t('billing.overview.wa_note', { left: formatNumber(left) })}
            </p>
        </Card>
    );
}

function CostCard({
    planName,
    spend,
}: {
    planName: string;
    spend: Overview['month_spend'];
}) {
    const t = useT();

    return (
        <Card className="gap-3 p-5 shadow-sm">
            <h2 className="text-title text-primary">
                {t('billing.overview.cost_title')}
            </h2>
            <dl className="flex flex-col gap-2 text-body-sm">
                <div className="flex justify-between gap-2">
                    <dt className="text-secondary">
                        {t('billing.overview.cost_plan', { plan: planName })}
                    </dt>
                    <dd className="text-primary tabular">
                        {formatBDT(spend.plan_minor)}
                    </dd>
                </div>
                <div className="flex justify-between gap-2">
                    <dt className="text-secondary">
                        {t('billing.overview.cost_topup')}
                    </dt>
                    <dd className="text-primary tabular">
                        {formatBDT(spend.topup_minor)}
                    </dd>
                </div>
                <div className="flex justify-between gap-2 border-t border-subtle pt-2">
                    <dt className="flex items-center gap-1.5 text-secondary">
                        <MessageCircle
                            className="size-4 text-success"
                            aria-hidden
                        />
                        {t('billing.overview.cost_meta')}
                    </dt>
                    <dd className="text-primary tabular">
                        $0.00 ≈ {formatBDT(0)}
                    </dd>
                </div>
            </dl>
            <p className="text-caption text-info-text">
                {t('billing.overview.cost_meta_note')}{' '}
                <Link
                    href={whatsappFees.url()}
                    className="text-link hover:underline"
                >
                    {t('billing.overview.cost_explainer')}
                </Link>
            </p>
        </Card>
    );
}

function MethodCard({
    label,
    method,
}: {
    label: string | null;
    method: string | null;
}) {
    const t = useT();

    return (
        <Card className="gap-3 p-5 shadow-sm">
            <h2 className="text-title text-primary">
                {t('billing.overview.method_title')}
            </h2>
            {label ? (
                <div className="flex items-center gap-3">
                    <MethodLogo method={method} />
                    <div className="flex min-w-0 flex-col">
                        <span className="text-label text-primary">
                            {t(`billing.methods.${method ?? 'manual'}`)}
                        </span>
                        <span className="truncate text-caption text-secondary tabular">
                            {label}
                        </span>
                    </div>
                </div>
            ) : (
                <p className="text-body-sm text-secondary">
                    {t('billing.overview.method_none')}
                </p>
            )}
            <p className="text-caption text-secondary">
                {t('billing.overview.method_note')}
            </p>
            <Button
                asChild
                variant="ghost"
                size="sm"
                className="self-start"
                leadingIcon={<Pencil />}
            >
                <Link href={topUp.url()}>{t('billing.actions.change')}</Link>
            </Button>
        </Card>
    );
}

BillingOverview.layout = billingLayout();
