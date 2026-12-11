import {
    CalendarPlus,
    Coins,
    CreditCard,
    Gift,
    RefreshCw,
    Repeat,
} from 'lucide-react';
import * as React from 'react';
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
import { ErrorState } from '@/components/ui/error-state';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toaster';
import { formatBDT, formatDate } from '@/lib/format';
import { markPaid } from '@/routes/admin/billing/payments';
import {
    show as workspaceBilling,
    update as workspaceBillingUpdate,
} from '@/routes/admin/billing/workspaces';
import type { BillingSummary, Payment } from './types';

type Payload = {
    workspace: { id: string; name: string };
    summary: BillingSummary;
    plans: { key: string; name: string; price_minor: number }[];
    payments: Payment[];
};

type Action =
    | 'change_plan'
    | 'extend'
    | 'comp'
    | 'credits'
    | 'manual_payment'
    | 'mark_paid';

const STATUS_TONE = {
    trialing: 'info',
    active: 'success',
    grace: 'warning',
    expired: 'danger',
    free: 'neutral',
} as const;

function xsrf(): string {
    const match = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]+)/);

    return match ? decodeURIComponent(match[1]) : '';
}

async function request<T>(
    url: string,
    method: 'GET' | 'POST',
    body?: unknown,
): Promise<T> {
    const res = await fetch(url, {
        method,
        credentials: 'same-origin',
        headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
            'X-XSRF-TOKEN': xsrf(),
        },
        ...(method !== 'GET' && body ? { body: JSON.stringify(body) } : {}),
    });
    const json = await res.json().catch(() => ({}));

    if (!res.ok) {
        const errors = (json as { errors?: Record<string, string[]> }).errors;
        throw new Error(
            errors
                ? Object.values(errors).flat()[0]
                : ((json as { message?: string }).message ??
                      `HTTP ${res.status}`),
        );
    }

    return json as T;
}

/**
 * Admin console · tenant detail · Subscription card (billing slot in `pages/admin/tenants/show.tsx`).
 * Fetches `GET /admin/billing/workspaces/{id}`; every action needs a reason and is audited (`admin.billing.*`).
 */
export default function AdminSubscriptionCard({
    workspaceId,
}: {
    workspaceId: string;
}) {
    const [data, setData] = React.useState<Payload | null>(null);
    const [error, setError] = React.useState<string | null>(null);
    const [loading, setLoading] = React.useState(true);
    const [action, setAction] = React.useState<{
        type: Action;
        payment?: Payment;
    } | null>(null);

    const load = React.useCallback(() => {
        setLoading(true);
        setError(null);
        request<{ data: Payload }>(workspaceBilling.url(workspaceId), 'GET')
            .then((r) => setData(r.data))
            .catch((e: Error) => setError(e.message))
            .finally(() => setLoading(false));
    }, [workspaceId]);

    React.useEffect(load, [load]);

    if (loading && !data) {
        return (
            <Card elevation="xs" aria-busy>
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-4 w-64" />
                <Skeleton shape="block" className="h-24" />
            </Card>
        );
    }

    if (error && !data) {
        return (
            <Card elevation="xs">
                <ErrorState
                    size="sm"
                    title="Subscription did not load"
                    description={error}
                    retryLabel="Retry"
                    onRetry={load}
                />
            </Card>
        );
    }

    if (!data) {
        return null;
    }

    const { summary, payments } = data;
    const sub = summary.subscription;
    const ai = summary.usage.ai_replies;
    const ends =
        sub.status === 'trialing'
            ? sub.trial_ends_at
            : sub.status === 'grace'
              ? sub.grace_ends_at
              : (sub.ends_at ?? sub.current_period_end);
    const pending = payments.filter(
        (p) =>
            p.status === 'pending_verification' ||
            (p.gateway === 'manual' && p.status === 'pending'),
    );

    return (
        <Card elevation="xs" className="min-w-0">
            <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-1">
                    <h2 className="flex items-center gap-2 text-h4 text-primary">
                        Subscription
                        <Badge
                            tone={STATUS_TONE[sub.status]}
                            dot
                            size="sm"
                            className="capitalize"
                        >
                            {sub.status}
                        </Badge>
                    </h2>
                    <p className="text-caption text-secondary">
                        Prepaid pass · every change needs a reason and is
                        audited
                    </p>
                </div>
                <Button
                    variant="ghost"
                    size="xs"
                    leadingIcon={<RefreshCw />}
                    onClick={load}
                    loading={loading}
                >
                    Refresh
                </Button>
            </div>

            <dl className="grid grid-cols-[minmax(7.5rem,auto)_1fr] gap-x-6 gap-y-2.5 text-body-sm">
                <dt className="text-secondary">Plan</dt>
                <dd className="text-primary">
                    {summary.plan?.name ?? sub.plan_key} · {sub.billing_cycle}
                    {summary.plan ? (
                        <span className="text-secondary">
                            {' '}
                            · {formatBDT(summary.plan.price_minor, 'en')}/30d
                        </span>
                    ) : null}
                </dd>
                <dt className="text-secondary">
                    {sub.status === 'trialing'
                        ? 'Trial ends'
                        : sub.status === 'grace'
                          ? 'Grace ends'
                          : 'Paid through'}
                </dt>
                <dd className="text-primary">
                    {ends ? formatDate(ends, 'en') : '—'}{' '}
                    <span className="text-secondary">
                        ({sub.days_left} days left)
                    </span>
                </dd>
                <dt className="text-secondary">AI replies</dt>
                <dd className="text-primary tabular">
                    {ai?.used ?? 0} / {ai?.limit ?? sub.ai_replies_quota} ·
                    credits {sub.credit_balance}
                    {!summary.ai_active ? (
                        <span className="text-danger-text"> · AI paused</span>
                    ) : null}
                </dd>
                <dt className="text-secondary">Last payment</dt>
                <dd className="text-primary">
                    {sub.last_payment_label ?? '—'}
                </dd>
            </dl>

            <div className="flex flex-wrap gap-2">
                <Button
                    size="sm"
                    variant="secondary"
                    leadingIcon={<Repeat />}
                    onClick={() => setAction({ type: 'change_plan' })}
                >
                    Change plan
                </Button>
                <Button
                    size="sm"
                    variant="secondary"
                    leadingIcon={<CalendarPlus />}
                    onClick={() => setAction({ type: 'extend' })}
                >
                    Extend
                </Button>
                <Button
                    size="sm"
                    variant="secondary"
                    leadingIcon={<Gift />}
                    onClick={() => setAction({ type: 'comp' })}
                >
                    Comp days
                </Button>
                <Button
                    size="sm"
                    variant="secondary"
                    leadingIcon={<Coins />}
                    onClick={() => setAction({ type: 'credits' })}
                >
                    Adjust credits
                </Button>
                <Button
                    size="sm"
                    variant="secondary"
                    leadingIcon={<CreditCard />}
                    onClick={() => setAction({ type: 'manual_payment' })}
                >
                    Record manual payment
                </Button>
            </div>

            {pending.length ? (
                <div className="flex flex-col gap-2 rounded-md border border-warning-subtle bg-warning-subtle/40 p-3">
                    <p className="text-label text-warning-text">
                        Waiting for verification
                    </p>
                    {pending.map((p) => (
                        <div
                            key={p.id}
                            className="flex flex-wrap items-center justify-between gap-2 text-body-sm"
                        >
                            <span className="text-primary">
                                {formatBDT(p.amount_minor, 'en')} · {p.purpose}{' '}
                                {p.plan_key ??
                                    (p.credits
                                        ? `${p.credits} credits`
                                        : '')}{' '}
                                · TrxID{' '}
                                <span className="font-mono">
                                    {p.gateway_trx_id ?? '—'}
                                </span>
                            </span>
                            <Button
                                size="xs"
                                onClick={() =>
                                    setAction({ type: 'mark_paid', payment: p })
                                }
                            >
                                Mark paid
                            </Button>
                        </div>
                    ))}
                </div>
            ) : null}

            {payments.length ? (
                <ul className="flex flex-col divide-y divide-subtle text-body-sm">
                    {payments.slice(0, 5).map((p) => (
                        <li
                            key={p.id}
                            className="flex items-center justify-between gap-3 py-2"
                        >
                            <span className="truncate text-secondary">
                                {formatDate(p.created_at, 'en')} · {p.purpose} ·{' '}
                                {p.method ?? p.gateway}
                            </span>
                            <span className="flex shrink-0 items-center gap-2">
                                <span className="text-primary tabular">
                                    {formatBDT(p.amount_minor, 'en')}
                                </span>
                                <Badge
                                    size="sm"
                                    tone={
                                        p.status === 'paid'
                                            ? 'success'
                                            : p.status === 'failed'
                                              ? 'danger'
                                              : p.status === 'cancelled'
                                                ? 'neutral'
                                                : 'warning'
                                    }
                                >
                                    {p.status.replace('_', ' ')}
                                </Badge>
                            </span>
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="text-body-sm text-secondary">No payments yet.</p>
            )}

            {action ? (
                <ActionDialog
                    action={action.type}
                    payment={action.payment}
                    plans={data.plans}
                    currentPlan={sub.plan_key}
                    onClose={() => setAction(null)}
                    onDone={(next) => {
                        setAction(null);

                        if (next) {
                            setData(next);
                        } else {
                            load();
                        }
                    }}
                    workspaceId={workspaceId}
                />
            ) : null}
        </Card>
    );
}

const TITLES: Record<Action, string> = {
    change_plan: 'Change plan',
    extend: 'Extend the paid-through date',
    comp: 'Comp free days',
    credits: 'Adjust top-up credits',
    manual_payment: 'Record a manual payment',
    mark_paid: 'Mark payment as paid',
};

function ActionDialog({
    action,
    payment,
    plans,
    currentPlan,
    workspaceId,
    onClose,
    onDone,
}: {
    action: Action;
    payment?: Payment;
    plans: Payload['plans'];
    currentPlan: string;
    workspaceId: string;
    onClose: () => void;
    onDone: (next: Payload | null) => void;
}) {
    const [planKey, setPlanKey] = React.useState(currentPlan);
    const [cycle, setCycle] = React.useState<'monthly' | 'annual'>('monthly');
    const [days, setDays] = React.useState('7');
    const [credits, setCredits] = React.useState('100');
    const [amount, setAmount] = React.useState('');
    const [trx, setTrx] = React.useState(payment?.gateway_trx_id ?? '');
    const [reason, setReason] = React.useState('');
    const [busy, setBusy] = React.useState(false);
    const [error, setError] = React.useState<string | null>(null);

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setBusy(true);
        setError(null);

        try {
            if (action === 'mark_paid' && payment) {
                await request(markPaid.url(payment.id), 'POST', {
                    note: reason,
                    trx_id: trx || null,
                });
                toast.success('Payment marked as paid');
                onDone(null);

                return;
            }

            const body: Record<string, unknown> = { action, reason };

            if (action === 'change_plan' || action === 'manual_payment') {
                body.plan_key = planKey;
                body.billing_cycle = cycle;
            }

            if (action === 'extend' || action === 'comp') {
                body.days = Number(days);
            }

            if (action === 'credits') {
                body.credits = Number(credits);
            }

            if (action === 'manual_payment') {
                body.amount_minor = amount
                    ? Math.round(Number(amount) * 100)
                    : undefined;
                body.trx_id = trx || undefined;
            }

            const r = await request<{ data: Payload }>(
                workspaceBillingUpdate.url(workspaceId),
                'POST',
                body,
            );
            toast.success('Subscription updated');
            onDone(r.data);
        } catch (err) {
            setError((err as Error).message);
        } finally {
            setBusy(false);
        }
    };

    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent>
                <form onSubmit={submit} className="contents">
                    <DialogHeader>
                        <DialogTitle>{TITLES[action]}</DialogTitle>
                        <DialogDescription>
                            Audited as admin.billing.* with your reason. The
                            merchant sees the result immediately.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogBody className="flex flex-col gap-4">
                        {action === 'change_plan' ||
                        action === 'manual_payment' ? (
                            <div className="grid gap-3 sm:grid-cols-2">
                                <Field label="Plan">
                                    <Select
                                        value={planKey}
                                        onValueChange={setPlanKey}
                                    >
                                        <SelectTrigger>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {plans.map((p) => (
                                                <SelectItem
                                                    key={p.key}
                                                    value={p.key}
                                                >
                                                    {p.name} ·{' '}
                                                    {formatBDT(
                                                        p.price_minor,
                                                        'en',
                                                    )}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </Field>
                                <Field label="Cycle">
                                    <Select
                                        value={cycle}
                                        onValueChange={(v) =>
                                            setCycle(v as 'monthly' | 'annual')
                                        }
                                    >
                                        <SelectTrigger>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="monthly">
                                                30-day pass
                                            </SelectItem>
                                            <SelectItem value="annual">
                                                Annual (360 days)
                                            </SelectItem>
                                        </SelectContent>
                                    </Select>
                                </Field>
                            </div>
                        ) : null}
                        {action === 'extend' || action === 'comp' ? (
                            <Field
                                label="Days"
                                hint={
                                    action === 'comp'
                                        ? 'Free days added to the pass (no payment).'
                                        : 'Moves the paid-through date.'
                                }
                            >
                                <Input
                                    type="number"
                                    min={1}
                                    max={366}
                                    value={days}
                                    onChange={(e) => setDays(e.target.value)}
                                />
                            </Field>
                        ) : null}
                        {action === 'credits' ? (
                            <Field
                                label="Credits"
                                hint="Negative to remove. Written to the credit ledger."
                            >
                                <Input
                                    type="number"
                                    value={credits}
                                    onChange={(e) => setCredits(e.target.value)}
                                />
                            </Field>
                        ) : null}
                        {action === 'manual_payment' ? (
                            <Field
                                label="Amount (৳)"
                                hint="Leave empty to use the plan price."
                            >
                                <Input
                                    inputMode="decimal"
                                    value={amount}
                                    onChange={(e) => setAmount(e.target.value)}
                                />
                            </Field>
                        ) : null}
                        {action === 'manual_payment' ||
                        action === 'mark_paid' ? (
                            <Field label="TrxID">
                                <Input
                                    value={trx}
                                    onChange={(e) => setTrx(e.target.value)}
                                />
                            </Field>
                        ) : null}
                        <Field
                            label="Reason"
                            required
                            error={error ?? undefined}
                        >
                            <Textarea
                                value={reason}
                                onChange={(e) => setReason(e.target.value)}
                                rows={2}
                                placeholder="e.g. Verified in the bKash merchant app"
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
                            loading={busy}
                            disabled={reason.trim().length < 3}
                        >
                            Confirm
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

export { AdminSubscriptionCard };
