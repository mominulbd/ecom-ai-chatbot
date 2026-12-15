import { Head, Link, router, useForm } from '@inertiajs/react';
import {
    Bell,
    MoreHorizontal,
    Plus,
    SlidersHorizontal,
    Sparkles,
    Users,
    X,
} from 'lucide-react';
import * as React from 'react';
import { Alert, AlertAction } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import type { BadgeTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import {
    Dialog,
    DialogBody,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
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
import { Textarea } from '@/components/ui/textarea';
import { Tooltip } from '@/components/ui/tooltip';
import { ReasonDialog } from '@/components/workspace/admin/dialogs';
import { date, num } from '@/components/workspace/admin/format';
import { BarChart, Panel } from '@/components/workspace/admin/ui';
import { cn } from '@/lib/utils';
import { show as tenantShow } from '@/routes/admin/tenants';
import { notify, reserve } from '@/routes/admin/whatsapp';
import {
    cancel as cancelRoute,
    move as moveRoute,
    priority as priorityRoute,
    release as releaseRoute,
    reserve as reserveEntry,
} from '@/routes/admin/whatsapp/entries';

type Priority = 'paid' | 'pilot' | 'trial';

type Entry = {
    id: string;
    position: number;
    workspace_id: string;
    name: string;
    plan: string;
    suspended: boolean;
    priority: Priority;
    priority_derived: Priority;
    priority_overridden: boolean;
    status: 'waiting' | 'reserved';
    requested_at: string;
    reserved_until: string | null;
    notified_at: string | null;
    note: string | null;
};

type Props = {
    usage: {
        cap: number;
        used: number;
        reserved: number;
        free: number;
        next_free_at: string | null;
        frees: { at: string; workspace_id: string; workspace_name: string }[];
        series: { day: string; count: number }[];
    };
    tier: {
        cap: number;
        next: number | null;
        verification: string;
        clear_days: number;
    };
    waitlist: { total: number; waiting: number; entries: Entry[] };
    tenants: { id: string; name: string }[];
};

const PRIORITY: Record<Priority, { label: string; tone: BadgeTone }> = {
    paid: { label: 'Paid', tone: 'success' },
    pilot: { label: 'Pilot', tone: 'brand' },
    trial: { label: 'Trial', tone: 'neutral' },
};

const VERIFICATION: Record<string, { label: string; tone: BadgeTone }> = {
    not_started: { label: 'Not started', tone: 'neutral' },
    in_review: { label: 'Verification in review', tone: 'warning' },
    verified: { label: 'Verified', tone: 'success' },
    rejected: { label: 'Verification rejected', tone: 'danger' },
};

/** "Sat 12 Dec 11:20" in the platform timezone (Figma). */
function slotTime(iso: string): string {
    const d = new Date(iso);
    const part = (o: Intl.DateTimeFormatOptions) =>
        new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka', ...o })
            .format(d)
            .replace(',', '');

    return `${part({ weekday: 'short' })} ${part({ day: 'numeric', month: 'short' })} ${part({ hour: '2-digit', minute: '2-digit', hour12: false })}`;
}

/** "6 d" / "6 h" / "12 m" since a time. */
function waited(iso: string): string {
    const minutes = Math.max(0, (Date.now() - new Date(iso).getTime()) / 60000);

    if (minutes >= 60 * 24) {
        return `${num(Math.floor(minutes / 1440))} d`;
    }

    if (minutes >= 60) {
        return `${num(Math.floor(minutes / 60))} h`;
    }

    return `${num(Math.floor(minutes))} m`;
}

function hoursLeft(iso: string): string {
    const h = Math.max(0, (new Date(iso).getTime() - Date.now()) / 3600000);

    return h >= 1 ? `${num(Math.ceil(h))} h` : `${num(Math.ceil(h * 60))} m`;
}

type Pending =
    | { kind: 'release' | 'cancel'; entry: Entry }
    | { kind: 'move'; entry: Entry; direction: 'up' | 'down' }
    | { kind: 'priority'; entry: Entry; priority: Priority | null };

/** Admin console · WhatsApp onboarding slots (Figma 34:142995 default, 34:143729 cap reached). */
export default function AdminWhatsappSlots({
    usage,
    tier,
    waitlist,
    tenants,
}: Props) {
    const [reserving, setReserving] = React.useState<Entry | 'new' | null>(
        null,
    );
    const [pending, setPending] = React.useState<Pending | null>(null);
    const capReached = usage.cap > 0 && usage.used >= usage.cap;
    const full = usage.free < 1;
    const sendNotify = () =>
        router.post(notify().url, {}, { preserveScroll: true });

    return (
        <>
            <Head title="WhatsApp slots · Admin" />
            <div className="flex flex-col gap-6">
                <PageHeader
                    title="WhatsApp onboarding slots"
                    description={`Meta limits Embedded Signups per rolling 7 days (${num(tier.cap)} now${tier.next ? `, ${num(tier.next)} after the next tier` : ''}). Priority: paid › pilot › trial.`}
                    actions={
                        <>
                            <Button variant="secondary" asChild>
                                {/* Platform settings module (admin.settings.*) owns the cap value. */}
                                <Link href="/admin/settings">
                                    <SlidersHorizontal aria-hidden />
                                    Cap settings
                                </Link>
                            </Button>
                            <Button onClick={() => setReserving('new')}>
                                <Plus aria-hidden />
                                Reserve slot
                            </Button>
                        </>
                    }
                />

                {capReached ? (
                    <Alert
                        type="error"
                        title={`Cap reached — ${num(usage.used)} of ${num(usage.cap)} Embedded Signups used in the last 7 days`}
                        description={`New WhatsApp connects are paused in the merchant app and merchants join the waitlist automatically.${usage.next_free_at ? ` Next slot frees ${slotTime(usage.next_free_at)}.` : ''}`}
                        action={
                            waitlist.waiting > 0 ? (
                                <AlertAction onClick={sendNotify}>
                                    Notify waitlist
                                </AlertAction>
                            ) : undefined
                        }
                    />
                ) : null}

                <div className="grid gap-4 xl:grid-cols-[minmax(0,700fr)_minmax(0,404fr)]">
                    <UsageCard usage={usage} capReached={capReached} />
                    <TierCard tier={tier} />
                </div>

                <Panel
                    title="Waitlist"
                    description={`${num(waitlist.total)} merchants · ${num(waitlist.entries.length)} shown · reordering needs a reason`}
                    action={
                        <Button
                            variant="secondary"
                            size="sm"
                            onClick={sendNotify}
                            disabled={waitlist.waiting === 0}
                        >
                            <Bell aria-hidden />
                            Notify all
                        </Button>
                    }
                >
                    {waitlist.entries.length === 0 ? (
                        <EmptyState
                            icon={<Users />}
                            title="Nobody is waiting"
                            description="Merchants join the waitlist from the WhatsApp connect flow when every slot is taken. Paid merchants are served first."
                            size="sm"
                        />
                    ) : (
                        <TableContainer>
                            <Table className="text-body-sm">
                                <TableHeader>
                                    <TableRow>
                                        <TableHead className="w-[60px]">
                                            Pos.
                                        </TableHead>
                                        <TableHead>Merchant</TableHead>
                                        <TableHead className="w-[106px]">
                                            Priority
                                        </TableHead>
                                        <TableHead className="w-[86px]">
                                            Waiting
                                        </TableHead>
                                        <TableHead className="w-[216px]">
                                            Slot
                                        </TableHead>
                                        <TableHead className="w-[176px]">
                                            <span className="sr-only">
                                                Actions
                                            </span>
                                        </TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {waitlist.entries.map((e, i) => (
                                        <WaitlistRow
                                            key={e.id}
                                            entry={e}
                                            first={i === 0}
                                            last={
                                                i ===
                                                waitlist.entries.length - 1
                                            }
                                            full={full}
                                            onReserve={() => setReserving(e)}
                                            onAction={setPending}
                                        />
                                    ))}
                                </TableBody>
                            </Table>
                        </TableContainer>
                    )}
                </Panel>
            </div>

            <ReserveDialog
                target={reserving}
                tenants={tenants}
                full={full}
                nextFreeAt={usage.next_free_at}
                onOpenChange={(o) => !o && setReserving(null)}
            />
            <PendingDialog
                pending={pending}
                onOpenChange={(o) => !o && setPending(null)}
            />
        </>
    );
}

AdminWhatsappSlots.layout = { breadcrumbs: [{ label: 'WhatsApp slots' }] };

/* ------------------------------------------------------------- Usage card */

function UsageCard({
    usage,
    capReached,
}: {
    usage: Props['usage'];
    capReached: boolean;
}) {
    const segments = Math.max(usage.cap, 1);
    // Very large caps (200/7 days) would make thin slivers: draw at most 20 segments, scaled.
    const drawn = Math.min(segments, 20);
    const per = segments / drawn;
    const usedSegs = Math.round(Math.min(usage.used, segments) / per);
    const reservedSegs = Math.min(
        drawn - usedSegs,
        Math.round(usage.reserved / per),
    );

    return (
        <Panel
            title="Rolling 7-day usage"
            description="Counted from Meta Embedded Signup completions"
        >
            <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
                <div className="flex shrink-0 flex-col gap-0.5">
                    <span
                        className={cn(
                            'text-display tabular',
                            capReached ? 'text-danger' : 'text-primary',
                        )}
                    >
                        {num(usage.used)} / {num(usage.cap)}
                    </span>
                    <span className="text-caption text-secondary">
                        Embedded Signups used
                    </span>
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <div
                        className="flex gap-1"
                        role="img"
                        aria-label={`${usage.used} of ${usage.cap} slots used, ${usage.reserved} reserved, ${usage.free} free`}
                    >
                        {Array.from({ length: drawn }, (_, i) => (
                            <span
                                key={i}
                                className={cn(
                                    'h-7 min-w-0 flex-1 rounded-sm',
                                    i < usedSegs
                                        ? capReached
                                            ? 'bg-danger'
                                            : 'bg-channel-whatsapp'
                                        : i < usedSegs + reservedSegs
                                          ? 'bg-info'
                                          : 'bg-muted',
                                )}
                            />
                        ))}
                    </div>
                    <span className="text-caption text-secondary">
                        {usage.free > 0
                            ? `${num(usage.free)} ${usage.free === 1 ? 'slot' : 'slots'} free · merchants can connect now`
                            : capReached
                              ? 'All slots used · resets as each signup ages past 7 days'
                              : 'All free slots are reserved for waitlisted merchants'}
                        {usage.reserved > 0 && usage.free > 0
                            ? ` · ${num(usage.reserved)} reserved`
                            : ''}
                    </span>
                </div>
            </div>

            <div className="border-t border-subtle" aria-hidden />

            {usage.frees.length ? (
                <div className="grid gap-3 sm:grid-cols-3">
                    {usage.frees.map((f) => (
                        <div
                            key={`${f.workspace_id}-${f.at}`}
                            className="flex min-w-0 flex-col gap-0.5 rounded-md bg-subtle p-2.5 text-caption text-secondary"
                        >
                            <span className="truncate text-label-sm">
                                Frees {slotTime(f.at)}
                            </span>
                            <span className="truncate">
                                used by {f.workspace_name}
                            </span>
                        </div>
                    ))}
                </div>
            ) : (
                <p className="text-caption text-secondary">
                    No Embedded Signups in the last 7 days — every slot is free.
                </p>
            )}

            <BarChart
                ariaLabel="Embedded Signups per day, last 7 days"
                height={64}
                format={(v) => `${num(v)} signups`}
                data={usage.series.map((d) => ({
                    key: d.day,
                    label: date(d.day, false),
                    value: d.count,
                }))}
            />
        </Panel>
    );
}

/* --------------------------------------------------------------- Tier card */

function TierCard({ tier }: { tier: Props['tier'] }) {
    const v = VERIFICATION[tier.verification] ?? VERIFICATION.not_started;

    return (
        <Panel title="Cap tier" className="gap-2.5">
            <dl className="flex flex-col gap-2.5 text-body-sm">
                <div className="flex gap-3">
                    <dt className="w-[120px] shrink-0 text-secondary">
                        Current cap
                    </dt>
                    <dd className="text-primary tabular">
                        {num(tier.cap)} / 7 days
                    </dd>
                </div>
                <div className="flex gap-3">
                    <dt className="w-[120px] shrink-0 text-secondary">
                        Next tier
                    </dt>
                    <dd className="text-primary tabular">
                        {tier.next
                            ? `${num(tier.next)} / 7 days after verification`
                            : 'Highest tier reached'}
                    </dd>
                </div>
                <div className="flex gap-3">
                    <dt className="w-[120px] shrink-0 text-secondary">
                        Status
                    </dt>
                    <dd>
                        <Badge tone={v.tone} size="sm" dot>
                            {v.label}
                        </Badge>
                    </dd>
                </div>
            </dl>
            <div className="flex items-center gap-3 rounded-lg bg-accent-subtle p-4">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-surface text-accent">
                    <Sparkles aria-hidden className="size-4" />
                </span>
                <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-label-lg text-accent-text">
                        Forecast
                    </span>
                    <span className="text-body-sm text-primary">
                        {tier.clear_days > 0
                            ? `At the current rate the waitlist clears in ~${num(tier.clear_days)} ${tier.clear_days === 1 ? 'day' : 'days'}. Paid merchants are served first.`
                            : 'No merchants are waiting. New WhatsApp connects go straight through while slots are free.'}
                    </span>
                </div>
            </div>
        </Panel>
    );
}

/* --------------------------------------------------------------- Table row */

function WaitlistRow({
    entry: e,
    first,
    last,
    full,
    onReserve,
    onAction,
}: {
    entry: Entry;
    first: boolean;
    last: boolean;
    full: boolean;
    onReserve: () => void;
    onAction: (p: Pending) => void;
}) {
    const p = PRIORITY[e.priority];
    const reserved = e.status === 'reserved' && e.reserved_until;

    return (
        <TableRow>
            <TableCell className="text-label text-primary tabular">
                #{num(e.position)}
            </TableCell>
            <TableCell>
                <div className="flex min-w-0 flex-col gap-0.5">
                    <Link
                        href={tenantShow(e.workspace_id).url}
                        className="truncate text-label text-primary hover:underline"
                    >
                        {e.name}
                    </Link>
                    <span className="truncate text-caption text-secondary">
                        {e.plan}
                        {e.note ? ` · ${e.note}` : ''}
                    </span>
                </div>
            </TableCell>
            <TableCell>
                <Tooltip
                    content={
                        e.priority_overridden
                            ? `Overridden by an admin (derived: ${PRIORITY[e.priority_derived].label})`
                            : undefined
                    }
                >
                    <Badge tone={p.tone} size="sm">
                        {p.label}
                        {e.priority_overridden ? '*' : ''}
                    </Badge>
                </Tooltip>
            </TableCell>
            <TableCell className="text-secondary tabular">
                {waited(e.requested_at)}
            </TableCell>
            <TableCell>
                {reserved ? (
                    <Badge tone="info" size="sm" dot>
                        Reserved · expires {hoursLeft(e.reserved_until!)}
                    </Badge>
                ) : e.suspended ? (
                    <Badge tone="danger" size="sm">
                        Blocked · suspended
                    </Badge>
                ) : (
                    <span className="text-secondary">Waiting</span>
                )}
            </TableCell>
            <TableCell>
                <div className="flex items-center gap-1.5">
                    {reserved ? (
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                                onAction({ kind: 'release', entry: e })
                            }
                        >
                            <X aria-hidden />
                            Release
                        </Button>
                    ) : (
                        <Tooltip
                            content={
                                e.suspended
                                    ? 'Unsuspend the tenant first'
                                    : full
                                      ? 'No free slot right now'
                                      : undefined
                            }
                        >
                            <span>
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={onReserve}
                                    disabled={full || e.suspended}
                                >
                                    <Plus aria-hidden />
                                    Reserve
                                </Button>
                            </span>
                        </Tooltip>
                    )}
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <IconButton
                                label={`More actions for ${e.name}`}
                                icon={<MoreHorizontal />}
                                size="sm"
                                variant="ghost"
                            />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-56">
                            <DropdownMenuItem
                                disabled={first}
                                onSelect={() =>
                                    onAction({
                                        kind: 'move',
                                        entry: e,
                                        direction: 'up',
                                    })
                                }
                            >
                                Move up…
                            </DropdownMenuItem>
                            <DropdownMenuItem
                                disabled={last}
                                onSelect={() =>
                                    onAction({
                                        kind: 'move',
                                        entry: e,
                                        direction: 'down',
                                    })
                                }
                            >
                                Move down…
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuLabel>
                                Priority override
                            </DropdownMenuLabel>
                            {(['paid', 'pilot', 'trial'] as const)
                                .filter((x) => x !== e.priority)
                                .map((x) => (
                                    <DropdownMenuItem
                                        key={x}
                                        onSelect={() =>
                                            onAction({
                                                kind: 'priority',
                                                entry: e,
                                                priority: x,
                                            })
                                        }
                                    >
                                        Set to {PRIORITY[x].label}…
                                    </DropdownMenuItem>
                                ))}
                            {e.priority_overridden ? (
                                <DropdownMenuItem
                                    onSelect={() =>
                                        onAction({
                                            kind: 'priority',
                                            entry: e,
                                            priority: null,
                                        })
                                    }
                                >
                                    Clear override…
                                </DropdownMenuItem>
                            ) : null}
                            <DropdownMenuSeparator />
                            <DropdownMenuItem asChild>
                                <Link href={tenantShow(e.workspace_id).url}>
                                    Open tenant
                                </Link>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                                destructive
                                onSelect={() =>
                                    onAction({ kind: 'cancel', entry: e })
                                }
                            >
                                Remove from waitlist…
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            </TableCell>
        </TableRow>
    );
}

/* ----------------------------------------------------------------- Dialogs */

function PendingDialog({
    pending,
    onOpenChange,
}: {
    pending: Pending | null;
    onOpenChange: (open: boolean) => void;
}) {
    // Keep the last value while the dialog animates out.
    const [last, setLast] = React.useState<Pending | null>(pending);

    if (pending && pending !== last) {
        setLast(pending);
    }

    const p = pending ?? last;

    if (!p) {
        return null;
    }

    const name = p.entry.name;
    const config = (() => {
        switch (p.kind) {
            case 'release':
                return {
                    title: `Release the slot held for ${name}?`,
                    description:
                        'The merchant goes back to waiting (keeping its place) and the slot becomes free for someone else.',
                    confirm: 'Release slot',
                    danger: true,
                    url: releaseRoute(p.entry.id).url,
                };
            case 'cancel':
                return {
                    title: `Remove ${name} from the waitlist?`,
                    description:
                        'The merchant will have to join again from the WhatsApp connect flow. A held reservation is released.',
                    confirm: 'Remove',
                    danger: true,
                    url: cancelRoute(p.entry.id).url,
                };
            case 'move':
                return {
                    title: `Move ${name} ${p.direction}?`,
                    description:
                        'Reordering swaps the merchant with its neighbour inside the same priority group. It is audited.',
                    confirm: `Move ${p.direction}`,
                    danger: false,
                    url: moveRoute(p.entry.id, {
                        query: { direction: p.direction },
                    }).url,
                };
            case 'priority':
                return {
                    title: p.priority
                        ? `Set ${name} to ${PRIORITY[p.priority].label} priority?`
                        : `Clear the priority override for ${name}?`,
                    description: p.priority
                        ? `Overrides the derived priority (${PRIORITY[p.entry.priority_derived].label}). Paid › pilot › trial decides the queue order.`
                        : `The merchant goes back to its derived priority (${PRIORITY[p.entry.priority_derived].label}).`,
                    confirm: p.priority ? 'Set priority' : 'Clear override',
                    danger: false,
                    url: priorityRoute(p.entry.id, {
                        query: { priority: p.priority ?? '' },
                    }).url,
                };
        }
    })();

    return (
        <ReasonDialog
            key={`${p.kind}-${p.entry.id}`}
            open={pending !== null}
            onOpenChange={onOpenChange}
            title={config.title}
            description={config.description}
            confirmLabel={config.confirm}
            danger={config.danger}
            action={{ url: config.url, method: 'post' }}
        />
    );
}

function ReserveDialog({
    target,
    tenants,
    full,
    nextFreeAt,
    onOpenChange,
}: {
    target: Entry | 'new' | null;
    tenants: Props['tenants'];
    full: boolean;
    nextFreeAt: string | null;
    onOpenChange: (open: boolean) => void;
}) {
    const form = useForm<{
        workspace_id: string;
        hours: number;
        note: string;
    }>({ workspace_id: '', hours: 48, note: '' });
    const entry = target && target !== 'new' ? target : null;

    const close = () => {
        onOpenChange(false);
        form.reset();
        form.clearErrors();
    };

    return (
        <Dialog open={target !== null} onOpenChange={(o) => !o && close()}>
            <DialogContent size="sm" lang="en">
                <form
                    className="flex min-h-0 flex-col"
                    onSubmit={(ev) => {
                        ev.preventDefault();
                        form.submit(
                            entry ? reserveEntry(entry.id) : reserve(),
                            { preserveScroll: true, onSuccess: close },
                        );
                    }}
                >
                    <DialogHeader>
                        <DialogTitle>
                            {entry
                                ? `Reserve a slot for ${entry.name}`
                                : 'Reserve a WhatsApp slot'}
                        </DialogTitle>
                        <DialogDescription className="text-body-sm">
                            The merchant is notified in the app and by email and
                            can start Embedded Signup right away. Unused
                            reservations go back to the waitlist when they
                            expire.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogBody className="flex flex-col gap-4">
                        {full ? (
                            <Alert
                                type="warning"
                                description={`No free slot right now${nextFreeAt ? `. The next one frees ${slotTime(nextFreeAt)}` : ''}.`}
                            />
                        ) : null}
                        {entry ? null : (
                            <Field
                                label="Tenant"
                                error={form.errors.workspace_id}
                            >
                                <Combobox
                                    options={tenants.map((t) => ({
                                        value: t.id,
                                        label: t.name,
                                    }))}
                                    value={form.data.workspace_id || null}
                                    onValueChange={(v) =>
                                        form.setData('workspace_id', v ?? '')
                                    }
                                    placeholder="Search tenants"
                                    searchPlaceholder="Tenant name"
                                    emptyText="No active tenant found"
                                    invalid={!!form.errors.workspace_id}
                                />
                            </Field>
                        )}
                        <SegmentedControl
                            label="Hold for"
                            value={String(form.data.hours)}
                            onValueChange={(v) =>
                                form.setData('hours', Number(v))
                            }
                            options={[24, 48, 72].map((h) => ({
                                value: String(h),
                                label: `${h} h`,
                            }))}
                            className="w-fit"
                        />
                        <Field
                            label="Note (optional, audited)"
                            error={form.errors.note}
                        >
                            <Textarea
                                value={form.data.note}
                                onChange={(ev) =>
                                    form.setData('note', ev.target.value)
                                }
                                rows={2}
                                maxLength={500}
                                placeholder="e.g. Paid pilot, onboarding call on Sunday"
                            />
                        </Field>
                    </DialogBody>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={close}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            loading={form.processing}
                            disabled={
                                full ||
                                (!entry && form.data.workspace_id === '')
                            }
                        >
                            Reserve slot
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
