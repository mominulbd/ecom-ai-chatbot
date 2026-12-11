import { Head, Link, router, useForm } from '@inertiajs/react';
import { Pencil } from 'lucide-react';
import * as React from 'react';
import type { Payment, Plan, RawPage } from '@/components/billing/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { Pagination } from '@/components/ui/pagination';
import { Switch } from '@/components/ui/switch';
import {
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { date, num, planName } from '@/components/workspace/admin/format';
import { setFilter, StatCard } from '@/components/workspace/admin/ui';
import { formatBDT } from '@/lib/format';
import { index as adminBillingIndex } from '@/routes/admin/billing';
import { markPaid } from '@/routes/admin/billing/payments';
import { update as planUpdate } from '@/routes/admin/billing/plans';
import { show as tenantShow } from '@/routes/admin/tenants';

type AdminPayment = Payment & {
    workspace: { id: string; name: string | null };
};
type AdminSub = {
    id: string;
    workspace: { id: string; name: string | null };
    plan_key: string;
    status: string;
    ends_at: string | null;
    ai_replies_quota: number;
    credit_balance: number;
    days_left: number;
};

type Props = {
    tab: 'plans' | 'subscriptions' | 'payments';
    plans: { data: Plan[] } | Plan[];
    payments: RawPage<AdminPayment>;
    subscriptions: RawPage<AdminSub>;
    stats: {
        revenue_month_formatted: string;
        paid_count: number;
        pending_verification: number;
        active: number;
        trialing: number;
        grace: number;
        free: number;
    };
    filters: { status: string | null };
};

const bdt = (minor: number | null | undefined) =>
    minor === null || minor === undefined ? '—' : formatBDT(minor, 'en');
const PAY_TONE: Record<
    string,
    'success' | 'danger' | 'warning' | 'neutral' | 'info'
> = {
    paid: 'success',
    failed: 'danger',
    pending: 'warning',
    pending_verification: 'warning',
    cancelled: 'neutral',
    refunded: 'info',
};
const SUB_TONE: Record<
    string,
    'success' | 'danger' | 'warning' | 'neutral' | 'info'
> = {
    active: 'success',
    trialing: 'info',
    grace: 'warning',
    expired: 'danger',
    free: 'neutral',
};

/** Admin console · Billing — plans & entitlements, subscriptions, payments (manual verification). English-only. */
export default function AdminBilling({
    tab,
    plans,
    payments,
    subscriptions,
    stats,
    filters,
}: Props) {
    const planList = Array.isArray(plans) ? plans : plans.data;
    const [editing, setEditing] = React.useState<Plan | null>(null);
    const [marking, setMarking] = React.useState<AdminPayment | null>(null);
    const go = (next: string) =>
        router.get(
            adminBillingIndex.url({ query: { tab: next } }),
            {},
            { preserveScroll: true },
        );

    return (
        <div className="flex flex-col gap-6">
            <Head title="Billing" />
            <PageHeader
                title="Billing"
                description="Prepaid passes, top-ups and manual payment verification. Every change is audited."
            />

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard
                    label="Revenue this month"
                    value={stats.revenue_month_formatted}
                    sub={`${num(stats.paid_count)} paid payments`}
                />
                <StatCard
                    label="Waiting for verification"
                    value={num(stats.pending_verification)}
                    sub="Manual bKash TrxIDs"
                    subTone={stats.pending_verification ? 'warning' : 'neutral'}
                />
                <StatCard
                    label="Active passes"
                    value={num(stats.active)}
                    sub={`${num(stats.trialing)} on trial`}
                />
                <StatCard
                    label="Grace · Free"
                    value={`${num(stats.grace)} · ${num(stats.free)}`}
                    sub="AI paused in grace"
                    subTone={stats.grace ? 'warning' : 'neutral'}
                />
            </div>

            <Tabs value={tab} onValueChange={go}>
                <TabsList>
                    <TabsTrigger value="payments">Payments</TabsTrigger>
                    <TabsTrigger value="subscriptions">
                        Subscriptions
                    </TabsTrigger>
                    <TabsTrigger value="plans">
                        Plans & entitlements
                    </TabsTrigger>
                </TabsList>
            </Tabs>

            {tab === 'plans' ? (
                <TableContainer>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Plan</TableHead>
                                <TableHead align="end">30 days</TableHead>
                                <TableHead align="end">Annual</TableHead>
                                <TableHead align="end">AI replies</TableHead>
                                <TableHead>Limits</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead className="w-10">
                                    <span className="sr-only">Edit</span>
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {planList.map((p) => (
                                <TableRow key={p.key}>
                                    <TableCell className="text-label text-primary">
                                        {p.name}
                                    </TableCell>
                                    <TableCell align="end" className="tabular">
                                        {bdt(p.price_minor)}
                                    </TableCell>
                                    <TableCell align="end" className="tabular">
                                        {bdt(p.annual_price_minor)}
                                    </TableCell>
                                    <TableCell align="end" className="tabular">
                                        {num(p.ai_replies)}
                                    </TableCell>
                                    <TableCell className="max-w-[22rem] text-caption text-secondary">
                                        {Object.entries(p.limits)
                                            .map(
                                                ([k, v]) =>
                                                    `${k.replace('_', ' ')} ${v === null ? '∞' : v}`,
                                            )
                                            .join(' · ')}
                                    </TableCell>
                                    <TableCell>
                                        <Badge
                                            size="sm"
                                            tone={
                                                p.is_active
                                                    ? 'success'
                                                    : 'neutral'
                                            }
                                        >
                                            {p.is_active
                                                ? p.is_public
                                                    ? 'Active'
                                                    : 'Hidden'
                                                : 'Inactive'}
                                        </Badge>
                                    </TableCell>
                                    <TableCell>
                                        <Button
                                            variant="ghost"
                                            size="xs"
                                            leadingIcon={<Pencil />}
                                            onClick={() => setEditing(p)}
                                        >
                                            Edit
                                        </Button>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </TableContainer>
            ) : null}

            {tab === 'subscriptions' ? (
                <RawTable
                    page={subscriptions}
                    pageName="subs_page"
                    empty="No subscriptions yet"
                >
                    <TableHeader>
                        <TableRow>
                            <TableHead>Workspace</TableHead>
                            <TableHead>Plan</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Ends</TableHead>
                            <TableHead align="end">AI quota</TableHead>
                            <TableHead align="end">Credits</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {subscriptions.data.map((s) => (
                            <TableRow key={s.id}>
                                <TableCell>
                                    <Link
                                        href={tenantShow.url(s.workspace.id)}
                                        className="text-label text-primary hover:underline"
                                    >
                                        {s.workspace.name ?? s.workspace.id}
                                    </Link>
                                </TableCell>
                                <TableCell>{planName(s.plan_key)}</TableCell>
                                <TableCell>
                                    <Badge
                                        size="sm"
                                        dot
                                        tone={SUB_TONE[s.status] ?? 'neutral'}
                                        className="capitalize"
                                    >
                                        {s.status}
                                    </Badge>
                                </TableCell>
                                <TableCell className="whitespace-nowrap">
                                    {date(s.ends_at)}{' '}
                                    <span className="text-caption text-secondary">
                                        ({s.days_left}d)
                                    </span>
                                </TableCell>
                                <TableCell align="end" className="tabular">
                                    {num(s.ai_replies_quota)}
                                </TableCell>
                                <TableCell align="end" className="tabular">
                                    {num(s.credit_balance)}
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </RawTable>
            ) : null}

            {tab === 'payments' ? (
                <>
                    <div className="flex flex-wrap gap-2">
                        {[
                            null,
                            'pending_verification',
                            'paid',
                            'failed',
                            'cancelled',
                        ].map((s) => (
                            <Button
                                key={s ?? 'all'}
                                size="xs"
                                variant={
                                    filters.status === s
                                        ? 'brand-subtle'
                                        : 'secondary'
                                }
                                onClick={() => setFilter('status', s)}
                            >
                                {s ? s.replace('_', ' ') : 'All'}
                            </Button>
                        ))}
                    </div>
                    <RawTable
                        page={payments}
                        pageName="payments_page"
                        empty="No payments match"
                    >
                        <TableHeader>
                            <TableRow>
                                <TableHead>Date</TableHead>
                                <TableHead>Workspace</TableHead>
                                <TableHead>Purpose</TableHead>
                                <TableHead>Method</TableHead>
                                <TableHead>TrxID</TableHead>
                                <TableHead align="end">Amount</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead className="w-24">
                                    <span className="sr-only">Actions</span>
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {payments.data.map((p) => (
                                <TableRow key={p.id}>
                                    <TableCell className="whitespace-nowrap">
                                        {date(p.created_at)}
                                    </TableCell>
                                    <TableCell>
                                        <Link
                                            href={tenantShow.url(
                                                p.workspace.id,
                                            )}
                                            className="text-label text-primary hover:underline"
                                        >
                                            {p.workspace.name ?? p.workspace.id}
                                        </Link>
                                    </TableCell>
                                    <TableCell className="text-body-sm">
                                        {p.purpose === 'plan'
                                            ? `${planName(p.plan_key ?? '')} · ${p.billing_cycle ?? 'monthly'}`
                                            : `Top-up ${num(p.credits ?? 0)}`}
                                    </TableCell>
                                    <TableCell className="text-body-sm">
                                        {p.payer_label ?? p.method ?? p.gateway}
                                    </TableCell>
                                    <TableCell className="font-mono text-caption">
                                        {p.gateway_trx_id ?? '—'}
                                    </TableCell>
                                    <TableCell align="end" className="tabular">
                                        {bdt(p.amount_minor)}
                                    </TableCell>
                                    <TableCell>
                                        <Badge
                                            size="sm"
                                            dot
                                            tone={
                                                PAY_TONE[p.status] ?? 'neutral'
                                            }
                                        >
                                            {p.status.replace('_', ' ')}
                                        </Badge>
                                    </TableCell>
                                    <TableCell>
                                        {p.status === 'pending_verification' ||
                                        (p.gateway === 'manual' &&
                                            p.status === 'pending') ? (
                                            <Button
                                                size="xs"
                                                onClick={() => setMarking(p)}
                                            >
                                                Mark paid
                                            </Button>
                                        ) : null}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </RawTable>
                </>
            ) : null}

            {editing ? (
                <PlanDialog plan={editing} onClose={() => setEditing(null)} />
            ) : null}
            {marking ? (
                <MarkPaidDialog
                    payment={marking}
                    onClose={() => setMarking(null)}
                />
            ) : null}
        </div>
    );
}

function RawTable<T>({
    page,
    pageName,
    empty,
    children,
}: {
    page: RawPage<T>;
    pageName: string;
    empty: string;
    children: React.ReactNode;
}) {
    if (!page.data.length) {
        return <EmptyState title={empty} size="sm" />;
    }

    return (
        <TableContainer>
            <Table>{children}</Table>
            {page.last_page > 1 ? (
                <div className="border-t border-default px-4 py-3">
                    <Pagination
                        page={page.current_page}
                        pageCount={page.last_page}
                        summary={`Showing ${num(page.from ?? 0)}–${num(page.to ?? 0)} of ${num(page.total)}`}
                        onPageChange={(n) => {
                            const url = new URL(window.location.href);
                            url.searchParams.set(pageName, String(n));
                            router.get(
                                url.pathname + url.search,
                                {},
                                { preserveScroll: true, preserveState: true },
                            );
                        }}
                    />
                </div>
            ) : null}
        </TableContainer>
    );
}

function PlanDialog({ plan, onClose }: { plan: Plan; onClose: () => void }) {
    const form = useForm({
        price: String(plan.price_minor / 100),
        annual:
            plan.annual_price_minor !== null
                ? String(plan.annual_price_minor / 100)
                : '',
        ai_replies: String(plan.ai_replies),
        limits: Object.fromEntries(
            Object.entries(plan.limits).map(([k, v]) => [
                k,
                v === null ? '' : String(v),
            ]),
        ) as Record<string, string>,
        is_active: plan.is_active,
        is_public: plan.is_public,
        reason: '',
    });

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        form.transform((d) => ({
            price_minor: Math.round(Number(d.price) * 100),
            annual_price_minor:
                d.annual === '' ? null : Math.round(Number(d.annual) * 100),
            ai_replies: Number(d.ai_replies),
            limits: Object.fromEntries(
                Object.entries(d.limits).map(([k, v]) => [
                    k,
                    v === '' ? null : Number(v),
                ]),
            ),
            is_active: d.is_active,
            is_public: d.is_public,
            reason: d.reason,
        }));
        form.patch(planUpdate.url(plan.id), {
            preserveScroll: true,
            onSuccess: onClose,
        });
    };

    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="max-w-xl">
                <form onSubmit={submit} className="contents">
                    <DialogHeader>
                        <DialogTitle>Edit {plan.name}</DialogTitle>
                        <DialogDescription>
                            Applies to new passes and renewals. Running passes
                            keep their quota until the next cycle.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogBody className="flex flex-col gap-4">
                        <div className="grid gap-3 sm:grid-cols-3">
                            <Field
                                label="Price / 30 days (৳)"
                                error={
                                    (
                                        form.errors as Record<
                                            string,
                                            string | undefined
                                        >
                                    ).price_minor
                                }
                            >
                                <Input
                                    inputMode="decimal"
                                    value={form.data.price}
                                    onChange={(e) =>
                                        form.setData('price', e.target.value)
                                    }
                                />
                            </Field>
                            <Field
                                label="Annual (৳)"
                                error={
                                    (
                                        form.errors as Record<
                                            string,
                                            string | undefined
                                        >
                                    ).annual_price_minor
                                }
                            >
                                <Input
                                    inputMode="decimal"
                                    value={form.data.annual}
                                    onChange={(e) =>
                                        form.setData('annual', e.target.value)
                                    }
                                />
                            </Field>
                            <Field
                                label="AI replies"
                                error={form.errors.ai_replies}
                            >
                                <Input
                                    inputMode="numeric"
                                    value={form.data.ai_replies}
                                    onChange={(e) =>
                                        form.setData(
                                            'ai_replies',
                                            e.target.value,
                                        )
                                    }
                                />
                            </Field>
                        </div>
                        <div className="grid gap-3 sm:grid-cols-3">
                            {Object.keys(form.data.limits).map((k) => (
                                <Field
                                    key={k}
                                    label={k.replace('_', ' ')}
                                    hint="Empty = unlimited"
                                >
                                    <Input
                                        inputMode="numeric"
                                        value={form.data.limits[k]}
                                        onChange={(e) =>
                                            form.setData('limits', {
                                                ...form.data.limits,
                                                [k]: e.target.value,
                                            })
                                        }
                                    />
                                </Field>
                            ))}
                        </div>
                        <div className="flex flex-wrap gap-6">
                            <Switch
                                checked={form.data.is_active}
                                onCheckedChange={(c) =>
                                    form.setData('is_active', c)
                                }
                                label="Active"
                            />
                            <Switch
                                checked={form.data.is_public}
                                onCheckedChange={(c) =>
                                    form.setData('is_public', c)
                                }
                                label="Shown on the plans page"
                            />
                        </div>
                        <Field
                            label="Reason"
                            required
                            error={form.errors.reason}
                        >
                            <Textarea
                                rows={2}
                                value={form.data.reason}
                                onChange={(e) =>
                                    form.setData('reason', e.target.value)
                                }
                            />
                        </Field>
                    </DialogBody>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={onClose}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            loading={form.processing}
                            disabled={form.data.reason.trim().length < 3}
                        >
                            Save plan
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function MarkPaidDialog({
    payment,
    onClose,
}: {
    payment: AdminPayment;
    onClose: () => void;
}) {
    const form = useForm({ note: '', trx_id: payment.gateway_trx_id ?? '' });

    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent>
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        form.post(markPaid.url(payment.id), {
                            preserveScroll: true,
                            onSuccess: onClose,
                        });
                    }}
                    className="contents"
                >
                    <DialogHeader>
                        <DialogTitle>
                            Mark {bdt(payment.amount_minor)} as paid
                        </DialogTitle>
                        <DialogDescription>
                            {payment.workspace.name} ·{' '}
                            {payment.purpose === 'plan'
                                ? planName(payment.plan_key ?? '')
                                : `${num(payment.credits ?? 0)} credits`}
                            . Activates the plan / adds credits and issues the
                            invoice. Audited.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogBody className="flex flex-col gap-4">
                        <Field label="TrxID" error={form.errors.trx_id}>
                            <Input
                                value={form.data.trx_id}
                                onChange={(e) =>
                                    form.setData('trx_id', e.target.value)
                                }
                            />
                        </Field>
                        <Field
                            label="Verification note"
                            required
                            error={form.errors.note}
                        >
                            <Textarea
                                rows={2}
                                value={form.data.note}
                                onChange={(e) =>
                                    form.setData('note', e.target.value)
                                }
                                placeholder="Checked in the bKash merchant app"
                            />
                        </Field>
                    </DialogBody>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={onClose}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            loading={form.processing}
                            disabled={form.data.note.trim().length < 3}
                        >
                            Mark paid
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

AdminBilling.layout = { breadcrumbs: [{ label: 'Billing' }] };
