/**
 * Admin console · channel health actions (spec §6.3 #3, #10): re-check now, force resubscribe, notify tenant,
 * bulk versions, and the tenant detail Channels tab cards (Figma 36:44076, 33:96475).
 * Resubscribe / notify ask for an audited reason. Notify is limited to once per channel per 24 h (server-enforced).
 */
import { router, useForm } from '@inertiajs/react';
import {
    Bell,
    MoreHorizontal,
    RefreshCw,
    Send,
    Sparkles,
    Zap,
} from 'lucide-react';
import * as React from 'react';
import { Button } from '@/components/ui/button';
import { ChannelIcon } from '@/components/ui/channel-icon';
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
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { IconButton } from '@/components/ui/icon-button';
import { Textarea } from '@/components/ui/textarea';
import { Tooltip } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { bulk, notify, recheck, resubscribe } from '@/routes/admin/channels';
import { CHANNEL_NAMES, num, pct, relative } from './format';
import type { ChannelHealthItem } from './types';
import { HealthChip, KeyValue } from './ui';

/** ChannelHealthResource fields added for the channel actions. */
export type ChannelActionItem = ChannelHealthItem & {
    external_parent_id?: string | null;
    issue?: string | null;
    checked_at?: string | null;
    checks?: { key: string; status: 'ok' | 'warn' | 'fail'; value?: string }[];
    quality_rating?: string | null;
    messaging_tier?: string | null;
    comments_enabled?: boolean;
    last_notified_at?: string | null;
};

export type ChannelAction = 'recheck' | 'resubscribe' | 'notify';

const COOLDOWN_MS = 24 * 60 * 60 * 1000;

export const channelIconKind = (type: string) =>
    type === 'fb_comments' ? 'facebook' : type;

/** Notified in the last 24 h: the server refuses another nudge. */
export function notifyCoolingDown(c: ChannelActionItem): boolean {
    return (
        !!c.last_notified_at &&
        Date.now() - new Date(c.last_notified_at).getTime() < COOLDOWN_MS
    );
}

/** The one-click action Figma shows per row: reconnect problems → Notify, subscription problems → Resubscribe. */
export function primaryAction(c: ChannelActionItem): 'notify' | 'resubscribe' {
    if (c.status === 'needs_reauth' || c.token_status === 'expired') {
        return 'notify';
    }

    if (!c.webhook_subscribed || c.health === 'broken') {
        return 'resubscribe';
    }

    return 'notify';
}

const MAX_BULK = 100;

/* --------------------------------------------------------------- Re-check */

/** POST re-check now; returns [run, pendingId]. */
export function useRecheck(): [(id: string) => void, string | null] {
    const [pending, setPending] = React.useState<string | null>(null);

    const run = React.useCallback((id: string) => {
        setPending(id);
        router.post(
            recheck(id).url,
            {},
            { preserveScroll: true, onFinish: () => setPending(null) },
        );
    }, []);

    return [run, pending];
}

/* ------------------------------------------------------------ Reason dialog */

export type ActionTarget = {
    action: 'resubscribe' | 'notify' | 'recheck';
    /** One channel → single route; several → bulk route. */
    channels: ChannelActionItem[];
};

const COPY = {
    resubscribe: {
        title: (n: number, name: string) =>
            n === 1
                ? `Force resubscribe ${name}`
                : `Force resubscribe ${num(n)} channels`,
        description:
            'Re-registers our app on subscribed_apps with the stored token (Page, Instagram account, WABA or TikTok app). If Meta rejects the token, the channel is marked “needs reconnect”.',
        confirm: 'Resubscribe',
        icon: <Zap />,
    },
    notify: {
        title: (n: number, name: string) =>
            n === 1 ? `Notify ${name}` : `Notify ${num(n)} tenants`,
        description:
            'Owners and admins get an in-app notification and an email in their own language, with a one-tap link to Channels. At most once per channel every 24 h.',
        confirm: 'Send notification',
        icon: <Bell />,
    },
    recheck: {
        title: (n: number, name: string) =>
            n === 1 ? `Re-check ${name}` : `Re-check ${num(n)} channels`,
        description:
            'Runs the live health check now: debug_token, subscribed_apps, permissions and WhatsApp quality.',
        confirm: 'Re-check now',
        icon: <RefreshCw />,
    },
} as const;

export function ChannelActionDialog({
    target,
    onOpenChange,
    onDone,
}: {
    target: ActionTarget | null;
    onOpenChange: (open: boolean) => void;
    onDone?: () => void;
}) {
    const form = useForm<{ reason: string }>({ reason: '' });
    const open = target !== null;
    const action = target?.action ?? 'resubscribe';
    const channels = target?.channels ?? [];
    const single = channels.length === 1 ? channels[0] : null;
    const copy = COPY[action];
    const needsReason = action !== 'recheck';
    const cooling = channels.filter(notifyCoolingDown).length;
    // Header actions may include channels outside the current tab (only their ids are known).
    const listed = channels
        .slice(0, MAX_BULK)
        .filter((c) => c.external_id !== '');
    const hidden = Math.min(channels.length, MAX_BULK) - listed.length;
    const reconnect = single ? single.status === 'needs_reauth' : true;

    const close = (o: boolean) => {
        onOpenChange(o);

        if (!o) {
            form.reset();
            form.clearErrors();
        }
    };

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        const options = {
            preserveScroll: true,
            onSuccess: () => {
                close(false);
                onDone?.();
            },
        };

        if (single) {
            const route =
                action === 'notify'
                    ? notify(single.id)
                    : action === 'recheck'
                      ? recheck(single.id)
                      : resubscribe(single.id);
            form.transform((d) => (needsReason ? d : {}));
            form.submit(route, options);

            return;
        }

        form.transform((d) => ({
            action,
            ids: channels.slice(0, MAX_BULK).map((c) => c.id),
            reason: needsReason ? d.reason : null,
        }));
        form.submit(bulk(), options);
    };

    return (
        <Dialog open={open} onOpenChange={close}>
            <DialogContent size="sm" lang="en">
                <form onSubmit={submit} className="flex min-h-0 flex-col">
                    <DialogHeader className="flex-row items-start gap-3">
                        <span
                            className={cn(
                                'flex size-10 shrink-0 items-center justify-center rounded-full [&_svg]:size-5',
                                action === 'notify'
                                    ? 'bg-brand-subtle text-brand-text'
                                    : 'bg-warning-subtle text-warning-text',
                            )}
                        >
                            {copy.icon}
                        </span>
                        <span className="flex flex-col gap-1">
                            <DialogTitle>
                                {copy.title(
                                    channels.length,
                                    single?.name ?? '',
                                )}
                            </DialogTitle>
                            <DialogDescription className="text-body-sm">
                                {copy.description}
                            </DialogDescription>
                        </span>
                    </DialogHeader>
                    <DialogBody className="flex flex-col gap-4">
                        {channels.length > 1 ? (
                            <ul className="flex max-h-40 flex-col gap-2 overflow-y-auto rounded-md border border-default p-3">
                                {listed.map((c) => (
                                    <li
                                        key={c.id}
                                        className="flex items-center gap-2 text-body-sm"
                                    >
                                        <ChannelIcon
                                            channel={channelIconKind(c.type)}
                                            size={16}
                                        />
                                        <span className="min-w-0 flex-1 truncate text-primary">
                                            {c.workspace?.name ?? c.name}
                                            <span className="text-secondary">
                                                {' · '}
                                                {c.name}
                                            </span>
                                        </span>
                                        <HealthChip health={c.health} />
                                    </li>
                                ))}
                                {hidden > 0 ? (
                                    <li className="text-caption text-secondary">
                                        and {num(hidden)} more not shown in this
                                        view
                                    </li>
                                ) : null}
                            </ul>
                        ) : null}
                        {action === 'notify' && cooling > 0 ? (
                            <p className="rounded-md bg-warning-subtle p-3 text-body-sm text-warning-text">
                                {channels.length === 1
                                    ? `Already notified ${relative(single?.last_notified_at)}. The tenant can be notified again 24 h after the last reminder.`
                                    : `${num(cooling)} of these were notified in the last 24 h and will be skipped.`}
                            </p>
                        ) : null}
                        {needsReason ? (
                            <Field
                                label="Reason (audited)"
                                error={form.errors.reason}
                            >
                                <Textarea
                                    value={form.data.reason}
                                    onChange={(e) =>
                                        form.setData('reason', e.target.value)
                                    }
                                    rows={3}
                                    maxLength={500}
                                    required
                                    placeholder={
                                        action === 'notify'
                                            ? 'e.g. Token expired after a Page password change'
                                            : 'e.g. Ticket #4907 · webhook stopped after app update'
                                    }
                                    invalid={!!form.errors.reason}
                                />
                            </Field>
                        ) : null}
                        {action === 'notify' ? (
                            <div className="flex flex-col gap-1 rounded-md bg-subtle p-3">
                                <span className="text-caption text-secondary">
                                    The tenant receives (Bangla shown, English
                                    for English users)
                                </span>
                                <span
                                    lang="bn"
                                    className="text-body-sm text-primary"
                                >
                                    {reconnect
                                        ? '“আপনার চ্যানেলটি আবার কানেক্ট করুন। নতুন মেসেজ আসছে না, চ্যানেল পেজে গিয়ে আবার কানেক্ট করুন, এক মিনিটেই হয়ে যাবে।”'
                                        : '“আপনার চ্যানেলে একটু মনোযোগ দরকার। কাস্টমারের মেসেজ যেন ঠিকমতো আসে, তাই চ্যানেল পেজে গিয়ে আবার কানেক্ট করুন।”'}
                                </span>
                            </div>
                        ) : null}
                    </DialogBody>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={() => close(false)}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            leadingIcon={copy.icon}
                            loading={form.processing}
                            disabled={
                                (needsReason &&
                                    form.data.reason.trim().length < 5) ||
                                (action === 'notify' &&
                                    channels.length === cooling)
                            }
                        >
                            {copy.confirm}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

/* -------------------------------------------------------------- Row actions */

/** Table row: Figma's one-click text action (Notify / Resubscribe) + a menu with every action. */
export function ChannelRowActions({
    channel,
    onAction,
    onRecheck,
    rechecking,
}: {
    channel: ChannelActionItem;
    onAction: (t: ActionTarget) => void;
    onRecheck: (id: string) => void;
    rechecking: boolean;
}) {
    const main = primaryAction(channel);
    const cooling = notifyCoolingDown(channel);
    const mainDisabled = main === 'notify' && cooling;

    const mainButton = (
        <Button
            size="sm"
            variant="ghost"
            leadingIcon={main === 'notify' ? <Bell /> : <Zap />}
            disabled={mainDisabled}
            onClick={() => onAction({ action: main, channels: [channel] })}
        >
            {main === 'notify' ? 'Notify' : 'Resubscribe'}
        </Button>
    );

    return (
        <span className="flex items-center justify-end gap-1">
            {mainDisabled ? (
                <Tooltip
                    content={`Notified ${relative(channel.last_notified_at)} · once per 24 h`}
                >
                    <span tabIndex={0}>{mainButton}</span>
                </Tooltip>
            ) : (
                mainButton
            )}
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <IconButton
                        size="sm"
                        variant="ghost"
                        label={`More actions for ${channel.name}`}
                        icon={<MoreHorizontal />}
                    />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                    <DropdownMenuItem
                        disabled={rechecking}
                        onSelect={() => onRecheck(channel.id)}
                    >
                        <RefreshCw
                            className={cn(rechecking && 'animate-spin')}
                        />
                        Re-check now
                    </DropdownMenuItem>
                    <DropdownMenuItem
                        onSelect={() =>
                            onAction({
                                action: 'resubscribe',
                                channels: [channel],
                            })
                        }
                    >
                        <Zap />
                        Force resubscribe
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                        disabled={cooling}
                        onSelect={() =>
                            onAction({ action: 'notify', channels: [channel] })
                        }
                    >
                        <Bell />
                        {cooling
                            ? `Notified ${relative(channel.last_notified_at)}`
                            : 'Notify tenant'}
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
        </span>
    );
}

/* ------------------------------------------------------------ Bulk toolbar */

export function ChannelBulkBar({
    selected,
    onAction,
    onClear,
}: {
    selected: ChannelActionItem[];
    onAction: (t: ActionTarget) => void;
    onClear: () => void;
}) {
    if (selected.length === 0) {
        return null;
    }

    return (
        <div
            role="toolbar"
            aria-label="Bulk channel actions"
            className="flex flex-wrap items-center gap-2 rounded-lg border border-focus bg-brand-subtle px-4 py-2 shadow-xs"
        >
            <span className="me-auto text-label text-brand-text tabular">
                {num(selected.length)} selected
            </span>
            <Button
                size="sm"
                variant="secondary"
                leadingIcon={<RefreshCw />}
                onClick={() =>
                    onAction({ action: 'recheck', channels: selected })
                }
            >
                Re-check
            </Button>
            <Button
                size="sm"
                variant="secondary"
                leadingIcon={<Zap />}
                onClick={() =>
                    onAction({ action: 'resubscribe', channels: selected })
                }
            >
                Resubscribe
            </Button>
            <Button
                size="sm"
                leadingIcon={<Bell />}
                onClick={() =>
                    onAction({ action: 'notify', channels: selected })
                }
            >
                Notify tenants
            </Button>
            <Button size="sm" variant="ghost" onClick={onClear}>
                Clear
            </Button>
        </div>
    );
}

/* -------------------------------------------------------- Insight banner */

/** Accent insight row (Figma: “7 Messenger tokens broke after Page password changes today”). */
export function ChannelInsight({
    title,
    body,
    actionLabel,
    onAction,
    disabled,
}: {
    title: string;
    body: React.ReactNode;
    actionLabel: string;
    onAction: () => void;
    disabled?: boolean;
}) {
    return (
        <div className="flex flex-wrap items-center gap-3 rounded-lg bg-accent-subtle px-4 py-4">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-surface text-accent-text [&_svg]:size-4">
                <Sparkles aria-hidden />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-label-lg text-accent-text">{title}</span>
                <span className="text-body-sm text-primary">{body}</span>
            </span>
            <Button
                size="sm"
                variant="secondary"
                leadingIcon={<Send />}
                onClick={onAction}
                disabled={disabled}
            >
                {actionLabel}
            </Button>
        </div>
    );
}

/* --------------------------------------------- Tenant detail · Channels tab */

function tokenLine(c: ChannelActionItem): string {
    if (c.status === 'needs_reauth' || c.token_status === 'expired') {
        return 'Expired · owner must reconnect';
    }

    if (c.token_status === 'expiring') {
        return `Expiring ${relative(c.token_expires_at)}`;
    }

    return c.type === 'instagram'
        ? 'Valid via Instagram Login'
        : 'Valid · debug_token OK';
}

function eventLine(c: ChannelActionItem): string {
    return `${relative(c.last_event_at)} · error rate ${c.error_rate_24h === null ? '0.0%' : pct(c.error_rate_24h)} (24h)`;
}

function details(
    c: ChannelActionItem,
): { label: string; value: React.ReactNode }[] {
    const webhook = c.webhook_subscribed ? (
        'subscribed_apps ✓'
    ) : (
        <span className="text-danger-text">
            Not subscribed: no new messages
        </span>
    );

    if (c.type === 'whatsapp') {
        return [
            {
                label: 'Quality rating',
                value: c.quality_rating
                    ? c.quality_rating.charAt(0) +
                      c.quality_rating.slice(1).toLowerCase()
                    : 'Unknown',
            },
            { label: 'Messaging tier', value: c.messaging_tier ?? '—' },
            { label: 'Token', value: tokenLine(c) },
            { label: 'Webhook', value: webhook },
            { label: 'Last event', value: eventLine(c) },
        ];
    }

    const rows: { label: string; value: React.ReactNode }[] = [
        { label: 'Token', value: tokenLine(c) },
        { label: 'Webhook', value: webhook },
        { label: 'Last event', value: eventLine(c) },
    ];

    if (c.type === 'instagram') {
        rows.push({
            label: 'Comments',
            value: c.comments_enabled ? 'Subscribed · comment→DM on' : 'Off',
        });
    }

    if (c.last_error) {
        rows.push({
            label: 'Last error',
            value: <span className="text-danger-text">{c.last_error}</span>,
        });
    }

    return rows;
}

function subtitle(c: ChannelActionItem): string {
    if (c.type === 'whatsapp') {
        return `${c.external_parent_id ? `WABA ${c.external_parent_id} · ` : ''}PNID ${c.external_id}`;
    }

    if (c.type === 'instagram') {
        return `IG ${c.external_id}`;
    }

    if (c.type === 'tiktok') {
        return `TikTok ${c.external_id}`;
    }

    return `Page ${c.external_id}`;
}

/** Tenant detail · Channels tab (Figma 33:96475): one card per connection with its support actions. */
export function TenantChannelCards({
    channels,
}: {
    channels: ChannelActionItem[];
}) {
    const [target, setTarget] = React.useState<ActionTarget | null>(null);
    const [runRecheck, rechecking] = useRecheck();
    const atRisk = channels.filter((c) => c.health !== 'healthy');

    if (channels.length === 0) {
        return (
            <EmptyState
                title="No channels connected"
                description="The tenant has not connected a Page, Instagram account, WhatsApp number or TikTok account yet."
            />
        );
    }

    return (
        <>
            <div className="grid gap-4 lg:grid-cols-2">
                {channels.map((c) => {
                    const main = primaryAction(c);
                    const cooling = notifyCoolingDown(c);

                    return (
                        <article
                            key={c.id}
                            className="flex flex-col gap-4 rounded-lg border border-default bg-surface p-5 shadow-xs"
                        >
                            <header className="flex items-start gap-3 border-b border-subtle pb-4">
                                <ChannelIcon
                                    channel={channelIconKind(c.type)}
                                    size={32}
                                    title={CHANNEL_NAMES[c.type]}
                                />
                                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                                    <span className="truncate text-title text-primary">
                                        {c.type === 'instagram' && c.username
                                            ? `@${c.username}`
                                            : c.name}
                                    </span>
                                    <span className="truncate font-mono-id text-caption text-secondary">
                                        {subtitle(c)}
                                    </span>
                                </span>
                                <HealthChip health={c.health} />
                            </header>
                            <KeyValue items={details(c)} />
                            <footer className="flex flex-wrap items-center gap-2">
                                <Button
                                    size="sm"
                                    variant={
                                        main === 'resubscribe' &&
                                        c.health !== 'healthy'
                                            ? 'primary'
                                            : 'secondary'
                                    }
                                    leadingIcon={<Zap />}
                                    onClick={() =>
                                        setTarget({
                                            action: 'resubscribe',
                                            channels: [c],
                                        })
                                    }
                                >
                                    Force resubscribe
                                </Button>
                                <Button
                                    size="sm"
                                    variant={
                                        main === 'notify' &&
                                        c.health !== 'healthy'
                                            ? 'primary'
                                            : 'ghost'
                                    }
                                    leadingIcon={<Bell />}
                                    disabled={cooling}
                                    onClick={() =>
                                        setTarget({
                                            action: 'notify',
                                            channels: [c],
                                        })
                                    }
                                >
                                    {cooling
                                        ? `Notified ${relative(c.last_notified_at)}`
                                        : 'Notify tenant'}
                                </Button>
                                <Button
                                    size="sm"
                                    variant="ghost"
                                    leadingIcon={
                                        <RefreshCw
                                            className={cn(
                                                rechecking === c.id &&
                                                    'animate-spin',
                                            )}
                                        />
                                    }
                                    disabled={rechecking === c.id}
                                    onClick={() => runRecheck(c.id)}
                                >
                                    Re-check now
                                </Button>
                                {c.checked_at ? (
                                    <span className="ms-auto text-caption text-tertiary">
                                        Checked {relative(c.checked_at)}
                                    </span>
                                ) : null}
                            </footer>
                        </article>
                    );
                })}
            </div>
            {atRisk.length > 0 ? (
                <ChannelInsight
                    title={
                        atRisk.length === 1
                            ? `${CHANNEL_NAMES[atRisk[0].type] ?? 'Channel'} ${atRisk[0].name} needs attention`
                            : `${num(atRisk.length)} channels need attention`
                    }
                    body={
                        <>
                            Send the owner a Bangla reminder with a one-tap
                            reconnect link:{' '}
                            <span lang="bn">“আপনার চ্যানেলটি আবার কানেক্ট করুন”</span>.
                        </>
                    }
                    actionLabel="Send reminder"
                    disabled={atRisk.every(notifyCoolingDown)}
                    onAction={() =>
                        setTarget({
                            action: 'notify',
                            channels: atRisk,
                        })
                    }
                />
            ) : null}
            <ChannelActionDialog
                target={target}
                onOpenChange={(o) => !o && setTarget(null)}
            />
        </>
    );
}
