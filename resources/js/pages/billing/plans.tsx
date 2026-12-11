import { Head, Link, router } from '@inertiajs/react';
import {
    Check,
    Inbox,
    Minus,
    PlayCircle,
    Plus,
    ShieldCheck,
    UsersRound,
    Zap,
    Video,
    Globe,
    MessageSquare,
} from 'lucide-react';
import * as React from 'react';
import type { BillingSummary, Plan } from '@/components/billing/types';
import { BillingTabs, billingLayout } from '@/components/billing/ui';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
    Dialog,
    DialogBody,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { IconButton } from '@/components/ui/icon-button';
import { PageHeader } from '@/components/ui/page-header';
import { SegmentedControl } from '@/components/ui/segmented-control';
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
import type { TFunction } from '@/i18n';
import { formatBDT, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { checkout } from '@/routes/billing';

type Props = {
    summary: BillingSummary;
    plans: { data: Plan[] } | Plan[];
    addons: Record<string, { price_minor: number }>;
};

/** Plans — Figma 33:63426: cycle switch, 4 plan cards, free-on-every-plan strip, add-ons, detailed comparison. */
export default function BillingPlans({ summary, plans, addons }: Props) {
    const t = useT();
    const list = Array.isArray(plans) ? plans : plans.data;
    const [cycle, setCycle] = React.useState<'monthly' | 'annual'>(
        summary.subscription.billing_cycle,
    );
    const [downgrade, setDowngrade] = React.useState<Plan | null>(null);
    const current = summary.subscription.plan_key;
    const currentSort = list.find((p) => p.key === current)?.sort ?? 0;

    const choose = (plan: Plan) => {
        if (plan.sort < currentSort) {
            setDowngrade(plan);

            return;
        }

        router.visit(checkout.url({ query: { plan: plan.key, cycle } }));
    };

    return (
        <div className="flex flex-col gap-6">
            <Head title={t('billing.plans.title')} />
            <PageHeader
                title={t('billing.plans.title')}
                description={t('billing.plans.description')}
                actions={
                    <Link
                        href="/tutorials"
                        className="inline-flex items-center gap-1.5 text-label text-link hover:underline"
                    >
                        <PlayCircle className="size-4" aria-hidden />
                        {t('billing.plans.which_plan')}
                    </Link>
                }
            >
                <BillingTabs />
            </PageHeader>

            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div className="flex flex-wrap items-center gap-3">
                    <SegmentedControl
                        label={t('billing.plans.title')}
                        value={cycle}
                        onValueChange={(v) => setCycle(v)}
                        options={[
                            {
                                value: 'monthly',
                                label: t('billing.plans.monthly'),
                            },
                            {
                                value: 'annual',
                                label: t('billing.plans.annual'),
                            },
                        ]}
                    />
                    <Badge tone="success" size="sm">
                        {t('billing.plans.annual_free')}
                    </Badge>
                </div>
                <p className="flex items-center gap-1.5 text-caption text-secondary">
                    <ShieldCheck className="size-4" aria-hidden />
                    {t('billing.plans.secure')}
                </p>
            </div>

            {list.length === 0 ? (
                <Card>
                    <EmptyState
                        title={t('billing.states.error_title')}
                        description={t('billing.states.error_body')}
                    />
                </Card>
            ) : (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    {list.map((plan) => (
                        <PlanCard
                            key={plan.key}
                            plan={plan}
                            cycle={cycle}
                            current={plan.key === current}
                            currentSort={currentSort}
                            onChoose={() => choose(plan)}
                        />
                    ))}
                </div>
            )}

            <section className="flex flex-col gap-4 rounded-lg border border-default bg-subtle p-6">
                <h2 className="text-h4 text-primary">
                    {t('billing.plans.free_all_title')}
                </h2>
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    {(
                        [
                            ['inbound', Inbox],
                            ['human', UsersRound],
                            ['saved', Zap],
                            ['video', Video],
                        ] as const
                    ).map(([key, Icon]) => (
                        <div key={key} className="flex items-start gap-3">
                            <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-brand-subtle text-brand-text">
                                <Icon className="size-4" aria-hidden />
                            </span>
                            <div className="flex flex-col gap-0.5">
                                <span className="text-label text-primary">
                                    {t(`billing.plans.free_all.${key}.title`)}
                                </span>
                                <span className="text-caption text-secondary">
                                    {t(`billing.plans.free_all.${key}.body`)}
                                </span>
                            </div>
                        </div>
                    ))}
                </div>
            </section>

            <section className="flex flex-col gap-3">
                <div className="flex flex-col gap-0.5">
                    <h2 className="text-h4 text-primary">
                        {t('billing.plans.addons_title')}
                    </h2>
                    <p className="text-body-sm text-secondary">
                        {t('billing.plans.addons_description')}
                    </p>
                </div>
                <div className="grid gap-4 md:grid-cols-3">
                    {(
                        [
                            ['seats', UsersRound],
                            ['fb_ig', Globe],
                            ['wa_numbers', MessageSquare],
                        ] as const
                    ).map(([key, Icon]) => (
                        <AddonCard
                            key={key}
                            icon={<Icon className="size-4" />}
                            addonKey={key}
                            price={addons[key]?.price_minor ?? 0}
                            initial={summary.subscription.addons[key] ?? 0}
                        />
                    ))}
                </div>
            </section>

            <section className="flex flex-col gap-3">
                <h2 className="text-h4 text-primary">
                    {t('billing.plans.compare_title')}
                </h2>
                <CompareTable plans={list} current={current} t={t} />
            </section>

            <Dialog
                open={downgrade !== null}
                onOpenChange={(o) => !o && setDowngrade(null)}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>
                            {t('billing.plans.downgrade_title', {
                                plan: downgrade?.name ?? '',
                            })}
                        </DialogTitle>
                        <DialogDescription>
                            {t('billing.plans.downgrade_body', {
                                plan: downgrade?.name ?? '',
                            })}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogBody>
                        <p className="rounded-md bg-subtle px-3 py-2.5 text-body-sm text-secondary">
                            {t('billing.plans.downgrade_note')}
                        </p>
                    </DialogBody>
                    <DialogFooter>
                        <Button
                            variant="secondary"
                            onClick={() => setDowngrade(null)}
                        >
                            {t('billing.actions.cancel')}
                        </Button>
                        <Button
                            onClick={() => {
                                const p = downgrade;
                                setDowngrade(null);

                                if (p && p.price_minor > 0) {
                                    router.visit(
                                        checkout.url({
                                            query: { plan: p.key, cycle },
                                        }),
                                    );
                                }
                            }}
                        >
                            {t('billing.plans.downgrade_confirm')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}

function planFeatures(plan: Plan, t: TFunction): (string | null)[] {
    const l = plan.limits;
    const f = plan.features;
    const n = (v: number | null | undefined) => formatNumber(v ?? 0);

    return [
        t('billing.plans.features.ai_replies', { count: n(plan.ai_replies) }),
        t('billing.plans.features.pages', { count: n(l.fb_pages) }),
        l.wa_numbers
            ? t('billing.plans.features.wa', { count: n(l.wa_numbers) })
            : null,
        (l.workspaces ?? 1) > 1
            ? t('billing.plans.features.seats_ws', {
                  count: n(l.seats),
                  ws: n(l.workspaces),
              })
            : t('billing.plans.features.seats', { count: n(l.seats) }),
        l.products === null
            ? t('billing.plans.features.products_unlimited', {
                  files: n(l.knowledge_files),
              })
            : t('billing.plans.features.products', {
                  count: n(l.products),
                  files: n(l.knowledge_files),
              }),
        f.pathao_redx
            ? t('billing.plans.features.steadfast_pathao')
            : f.steadfast
              ? t('billing.plans.features.steadfast')
              : t('billing.plans.features.cod'),
        f.analytics === 'agent'
            ? t('billing.plans.features.analytics_agent')
            : f.analytics === 'full'
              ? t('billing.plans.features.analytics_full')
              : f.analytics === 'sales'
                ? t('billing.plans.features.analytics_sales')
                : t('billing.plans.features.analytics_home'),
        f.support === 'priority'
            ? t('billing.plans.features.support_priority')
            : f.support === 'whatsapp'
              ? t('billing.plans.features.support_wa')
              : f.support === 'ticket'
                ? t('billing.plans.features.support_ticket')
                : t('billing.plans.features.history', {
                      days: n(Number(f.history_days ?? 90)),
                  }),
    ];
}

function PlanCard({
    plan,
    cycle,
    current,
    currentSort,
    onChoose,
}: {
    plan: Plan;
    cycle: 'monthly' | 'annual';
    current: boolean;
    currentSort: number;
    onChoose: () => void;
}) {
    const t = useT();
    const free = plan.price_minor === 0;
    const annual = cycle === 'annual' && plan.annual_price_minor !== null;
    const price = annual ? (plan.annual_price_minor ?? 0) : plan.price_minor;
    const popular = Boolean(plan.features.popular);
    const isUpgrade = plan.sort > currentSort;
    const features = planFeatures(plan, t);

    return (
        <Card
            className={cn(
                'gap-5 p-5',
                current && 'border-2 border-brand shadow-md',
            )}
        >
            <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                    <h3 className="text-h4 text-primary">{plan.name}</h3>
                    {current || popular ? (
                        <Badge tone="brand" size="sm">
                            {current && popular
                                ? t('billing.plans.current_popular')
                                : current
                                  ? t('billing.plans.current')
                                  : t('billing.plans.popular')}
                        </Badge>
                    ) : null}
                </div>
                <p className="min-h-10 text-caption text-secondary">
                    {plan.tagline}
                </p>
            </div>
            <div className="flex flex-col gap-2">
                <p className="flex items-baseline gap-1.5">
                    <span className="text-[30px] leading-9 font-semibold text-primary tabular">
                        {formatBDT(price)}
                    </span>
                    <span className="text-caption text-secondary">
                        {free
                            ? t('billing.plans.forever')
                            : annual
                              ? t('billing.plans.per_year')
                              : t('billing.plans.per_30')}
                    </span>
                </p>
                <p className="min-h-8 text-caption text-secondary">
                    {free
                        ? t('billing.plans.free_note')
                        : annual
                          ? t('billing.plans.monthly_note', {
                                price: formatBDT(plan.price_minor),
                            })
                          : plan.annual_price_minor
                            ? t('billing.plans.annual_note', {
                                  price: formatBDT(plan.annual_price_minor),
                              })
                            : null}
                </p>
            </div>
            {current ? (
                <Button variant="secondary" disabled block>
                    {t('billing.plans.current')}
                </Button>
            ) : (
                <Button
                    variant={isUpgrade ? 'primary' : 'secondary'}
                    block
                    onClick={onChoose}
                >
                    {isUpgrade
                        ? t('billing.plans.upgrade_to', { plan: plan.name })
                        : t('billing.plans.downgrade')}
                </Button>
            )}
            <ul className="flex flex-col gap-2.5 border-t border-subtle pt-4">
                {features.map((f, i) =>
                    f === null ? (
                        <li
                            key={i}
                            className="flex items-start gap-2 text-body-sm text-secondary"
                        >
                            <Minus
                                className="mt-0.5 size-4 shrink-0 text-tertiary"
                                aria-hidden
                            />
                            {t('billing.plans.features.no_wa')}
                        </li>
                    ) : (
                        <li
                            key={i}
                            className="flex items-start gap-2 text-body-sm text-primary"
                        >
                            <Check
                                className="mt-0.5 size-4 shrink-0 text-success"
                                aria-hidden
                            />
                            {f}
                        </li>
                    ),
                )}
            </ul>
        </Card>
    );
}

function AddonCard({
    icon,
    addonKey,
    price,
    initial,
}: {
    icon: React.ReactNode;
    addonKey: string;
    price: number;
    initial: number;
}) {
    const t = useT();
    const [count, setCount] = React.useState(initial);

    return (
        <Card className="gap-3 p-4">
            <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-label-lg text-primary">
                    {icon}
                    {t(`billing.plans.addons.${addonKey}.title`)}
                </span>
                <span className="text-label text-primary tabular">
                    {formatBDT(price)}
                </span>
            </div>
            <p className="text-caption text-secondary">
                {t(`billing.plans.addons.${addonKey}.body`)}
            </p>
            <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                    <IconButton
                        variant="secondary"
                        size="sm"
                        label="−"
                        icon={<Minus />}
                        onClick={() => setCount((c) => Math.max(0, c - 1))}
                        disabled={count === 0}
                    />
                    <span className="w-4 text-center text-label text-primary tabular">
                        {formatNumber(count)}
                    </span>
                    <IconButton
                        variant="secondary"
                        size="sm"
                        label="+"
                        icon={<Plus />}
                        onClick={() => setCount((c) => Math.min(20, c + 1))}
                    />
                </div>
                <span className="text-caption text-secondary">
                    {count > 0
                        ? t('billing.plans.addon_next_pass')
                        : t('billing.plans.addon_none')}
                </span>
            </div>
        </Card>
    );
}

function CompareTable({
    plans,
    current,
    t,
}: {
    plans: Plan[];
    current: string;
    t: TFunction;
}) {
    const value = (v: unknown): React.ReactNode => {
        if (v === true) {
            return (
                <Check className="mx-auto size-4 text-success" aria-label="✓" />
            );
        }

        if (v === false || v === null || v === undefined || v === 0) {
            return <span className="text-tertiary">—</span>;
        }

        if (typeof v === 'string') {
            return t(`billing.plans.values.${v}`);
        }

        return typeof v === 'number' ? String(v) : '—';
    };
    const historyKey = (days: number) =>
        days >= 1095
            ? 'years_3'
            : days >= 730
              ? 'years_2'
              : days >= 365
                ? 'year_1'
                : 'days_90';
    const auditKey = (days: number) =>
        days >= 365
            ? 'year_1'
            : days >= 90
              ? 'days_90'
              : days >= 30
                ? 'days_30'
                : null;
    const rows: [string, (p: Plan) => React.ReactNode][] = [
        ['test_lab', (p) => value(p.features.test_lab)],
        ['playbooks', (p) => value(p.features.playbooks)],
        ['pathao_redx', (p) => value(p.features.pathao_redx)],
        ['risk_score', (p) => value(p.features.risk_score)],
        [
            'history',
            (p) => value(historyKey(Number(p.features.history_days ?? 90))),
        ],
        [
            'audit_log',
            (p) => value(auditKey(Number(p.features.audit_days ?? 0)) ?? false),
        ],
        ['voice', (p) => value(p.features.voice_notes)],
        ['voice_calls', (p) => value(p.features.voice_calls)],
    ];

    return (
        <TableContainer>
            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead>{t('billing.plans.feature')}</TableHead>
                        {plans.map((p) => (
                            <TableHead
                                key={p.key}
                                align="center"
                                className={cn(
                                    p.key === current && 'text-brand-text',
                                )}
                            >
                                {p.name}
                                {p.key === current ? (
                                    <Badge
                                        tone="brand"
                                        size="sm"
                                        className="ms-2"
                                    >
                                        {t('billing.plans.current')}
                                    </Badge>
                                ) : null}
                            </TableHead>
                        ))}
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {rows.map(([key, render]) => (
                        <TableRow key={key}>
                            <TableCell className="text-primary">
                                {t(`billing.plans.compare.${key}`)}
                            </TableCell>
                            {plans.map((p) => (
                                <TableCell
                                    key={p.key}
                                    align="center"
                                    className="text-body-sm"
                                >
                                    {render(p)}
                                </TableCell>
                            ))}
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </TableContainer>
    );
}

BillingPlans.layout = billingLayout('billing.tabs.plans');
