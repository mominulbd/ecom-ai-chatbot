import { Head, router } from '@inertiajs/react';
import {
    CheckCircle2,
    Clock,
    EyeOff,
    Eye,
    ExternalLink,
    Plus,
    RefreshCw,
    Sparkles,
    Unplug,
    XCircle,
} from 'lucide-react';
import * as React from 'react';
import { TikTokConnectDialog } from '@/components/tiktok/tiktok-connect-dialog';
import { handle, isConnected } from '@/components/tiktok/types';
import type {
    ApprovalStatus,
    ReplyMode,
    TikTokComment,
    TikTokStatus,
} from '@/components/tiktok/types';
import { Alert } from '@/components/ui/alert';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import type { BadgeTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ChannelLogo } from '@/components/ui/channel-icon';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useT } from '@/i18n';
import { formatRelative } from '@/lib/format';
import { cn } from '@/lib/utils';
import tiktok, { index as tiktokIndex } from '@/routes/tiktok';
import comments from '@/routes/tiktok/comments';
import settingsRoutes from '@/routes/tiktok/settings';

type Filter = 'all' | 'unreplied' | 'replied' | 'hidden';

type Props = {
    status: TikTokStatus;
    comments: { data: TikTokComment[]; next_cursor: string | null };
    filter: Filter | 'failed';
    justConnected: boolean;
    canManage: boolean;
};

function xsrf(): string {
    return decodeURIComponent(
        document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/)?.[1] ?? '',
    );
}

/**
 * TikTok — channel status, settings and video comments (Figma 11 Channels: TikTok row, Connect TikTok 41:1731 / 41:1864).
 * DMs (Business Messaging) show in the shared inbox once approved and the `tiktok_dm` flag is on.
 */
export default function TikTokIndex({
    status,
    comments: page,
    filter,
    justConnected,
    canManage,
}: Props) {
    const t = useT();
    const connected = isConnected(status);
    const [connectOpen, setConnectOpen] = React.useState(
        justConnected && connected,
    );
    const [confirmDisconnect, setConfirmDisconnect] = React.useState(false);
    const [busy, setBusy] = React.useState<string | null>(null);

    const visit = (
        key: string,
        url: string,
        method: 'post' | 'patch' | 'delete',
        data?: Record<string, string | number | boolean>,
        after?: () => void,
    ) => {
        setBusy(key);
        router.visit(url, {
            method,
            data,
            preserveScroll: true,
            preserveState: true,
            onFinish: () => setBusy(null),
            onSuccess: after,
        });
    };

    const saveSettings = (
        patch: Partial<{
            comment_reply_mode: ReplyMode;
            notify_dm_available: boolean;
        }>,
    ) => visit('settings', settingsRoutes.update().url, 'patch', patch);

    const setFilter = (value: Filter) =>
        router.get(
            tiktokIndex().url,
            value === 'all' ? {} : { status: value },
            {
                preserveScroll: true,
                preserveState: true,
                only: ['comments', 'filter'],
            },
        );

    const closeResult = (open: boolean) => {
        setConnectOpen(open);

        if (!open && justConnected) {
            router.replace({
                url: tiktokIndex().url,
                preserveState: true,
                preserveScroll: true,
            });
        }
    };

    return (
        <>
            <Head title={t('tiktok.page.title')} />
            <div className="flex flex-col gap-6 p-4 sm:p-6">
                <PageHeader
                    title={t('tiktok.page.title')}
                    description={t('tiktok.page.subtitle')}
                    meta={
                        connected ? (
                            <Badge tone="neutral">
                                {handle(status.channel)}
                            </Badge>
                        ) : null
                    }
                    actions={
                        canManage ? (
                            connected ? (
                                <div className="flex flex-wrap gap-2">
                                    <Button
                                        variant="secondary"
                                        size="sm"
                                        leadingIcon={<RefreshCw />}
                                        loading={busy === 'sync'}
                                        onClick={() =>
                                            visit(
                                                'sync',
                                                tiktok.sync().url,
                                                'post',
                                            )
                                        }
                                    >
                                        {t('tiktok.page.sync')}
                                    </Button>
                                    <Button
                                        variant="danger-ghost"
                                        size="sm"
                                        leadingIcon={<Unplug />}
                                        onClick={() =>
                                            setConfirmDisconnect(true)
                                        }
                                    >
                                        {t('tiktok.page.disconnect')}
                                    </Button>
                                </div>
                            ) : (
                                <Button
                                    size="sm"
                                    leadingIcon={<Plus />}
                                    onClick={() => setConnectOpen(true)}
                                >
                                    {t('tiktok.card.connect')}
                                </Button>
                            )
                        ) : null
                    }
                />

                {!connected ? (
                    <Card>
                        <EmptyState
                            icon={
                                <ChannelLogo
                                    channel="tiktok"
                                    size={28}
                                    plate={false}
                                />
                            }
                            title={t('tiktok.page.not_connected_title')}
                            description={t('tiktok.page.not_connected_desc')}
                            actions={
                                canManage ? (
                                    <Button
                                        leadingIcon={<Plus />}
                                        onClick={() => setConnectOpen(true)}
                                    >
                                        {t('tiktok.card.connect')}
                                    </Button>
                                ) : null
                            }
                        />
                        <div className="mx-auto w-full max-w-md px-6 pb-6">
                            <ApprovalList status={status} />
                        </div>
                    </Card>
                ) : (
                    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
                        <div className="flex min-w-0 flex-col gap-4">
                            {status.channel.status === 'needs_reauth' ? (
                                <Alert
                                    type="error"
                                    title={t('tiktok.card.needs_reauth')}
                                    description={t(
                                        'tiktok.errors.channel_needs_reauth',
                                    )}
                                />
                            ) : null}
                            {status.channel.missing_scopes.length > 0 ? (
                                <Alert
                                    type="warning"
                                    description={t(
                                        'tiktok.page.missing_scopes',
                                        {
                                            scopes: status.channel.missing_scopes.join(
                                                ', ',
                                            ),
                                        },
                                    )}
                                />
                            ) : null}
                            <Card>
                                <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                    <CardTitle>
                                        {t('tiktok.page.comments')}
                                    </CardTitle>
                                    <SegmentedControl<Filter>
                                        size="sm"
                                        label={t('tiktok.page.comments')}
                                        value={
                                            filter === 'failed' ? 'all' : filter
                                        }
                                        onValueChange={setFilter}
                                        options={(
                                            [
                                                'all',
                                                'unreplied',
                                                'replied',
                                                'hidden',
                                            ] as Filter[]
                                        ).map((v) => ({
                                            value: v,
                                            label: t(`tiktok.page.filter_${v}`),
                                        }))}
                                    />
                                </CardHeader>
                                <CardContent className="flex flex-col gap-3">
                                    <p className="text-caption text-secondary">
                                        {t('tiktok.page.no_dm_note')}
                                    </p>
                                    {page.data.length === 0 ? (
                                        <EmptyState
                                            size="sm"
                                            icon={<Clock />}
                                            title={t(
                                                'tiktok.page.comments_empty_title',
                                            )}
                                            description={t(
                                                'tiktok.page.comments_empty_desc',
                                            )}
                                        />
                                    ) : (
                                        <ul className="flex flex-col divide-y divide-subtle rounded-lg border border-default">
                                            {page.data.map((c) => (
                                                <CommentRow
                                                    key={c.id}
                                                    comment={c}
                                                />
                                            ))}
                                        </ul>
                                    )}
                                    {page.next_cursor ? (
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            className="self-center"
                                            onClick={() =>
                                                router.get(
                                                    tiktokIndex().url,
                                                    {
                                                        ...(filter !== 'all'
                                                            ? { status: filter }
                                                            : {}),
                                                        cursor: page.next_cursor,
                                                    },
                                                    { preserveScroll: true },
                                                )
                                            }
                                        >
                                            {t('tiktok.page.load_more')}
                                        </Button>
                                    ) : null}
                                </CardContent>
                            </Card>
                        </div>

                        <div className="flex flex-col gap-4">
                            <HealthCard status={status} />
                            <Card>
                                <CardHeader>
                                    <CardTitle>
                                        {t('tiktok.page.settings')}
                                    </CardTitle>
                                </CardHeader>
                                <CardContent className="flex flex-col gap-4">
                                    <div className="flex flex-col gap-2">
                                        <p className="text-label font-medium text-primary">
                                            {t('tiktok.page.reply_mode')}
                                        </p>
                                        <SegmentedControl<ReplyMode>
                                            size="sm"
                                            label={t('tiktok.page.reply_mode')}
                                            value={
                                                status.channel.settings
                                                    .comment_reply_mode
                                            }
                                            onValueChange={(v) =>
                                                canManage &&
                                                saveSettings({
                                                    comment_reply_mode: v,
                                                })
                                            }
                                            options={(
                                                [
                                                    'auto',
                                                    'draft',
                                                    'off',
                                                ] as ReplyMode[]
                                            ).map((v) => ({
                                                value: v,
                                                label: t(
                                                    `tiktok.page.reply_mode_${v}`,
                                                ),
                                            }))}
                                        />
                                        <p className="text-caption text-secondary">
                                            {t('tiktok.page.reply_mode_hint')}
                                        </p>
                                    </div>
                                    {status.dm_enabled ? null : (
                                        <Switch
                                            size="sm"
                                            disabled={!canManage}
                                            checked={
                                                status.channel.settings
                                                    .notify_dm_available
                                            }
                                            onCheckedChange={(v) =>
                                                saveSettings({
                                                    notify_dm_available: v,
                                                })
                                            }
                                            label={t('tiktok.page.notify')}
                                        />
                                    )}
                                </CardContent>
                            </Card>
                            <Card>
                                <CardHeader>
                                    <CardTitle>
                                        {t('tiktok.page.approval')}
                                    </CardTitle>
                                </CardHeader>
                                <CardContent>
                                    <ApprovalList status={status} />
                                </CardContent>
                            </Card>
                        </div>
                    </div>
                )}
            </div>

            <TikTokConnectDialog
                open={connectOpen}
                onOpenChange={closeResult}
                status={status}
                result={justConnected && connected}
                onNotifyChange={(v) => saveSettings({ notify_dm_available: v })}
            />

            <Dialog
                open={confirmDisconnect}
                onOpenChange={setConfirmDisconnect}
            >
                <DialogContent size="sm">
                    <DialogHeader>
                        <DialogTitle>{t('tiktok.page.disconnect')}</DialogTitle>
                        <DialogDescription>
                            {t('tiktok.page.disconnect_confirm')}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            variant="ghost"
                            onClick={() => setConfirmDisconnect(false)}
                        >
                            {t('tiktok.connect.cancel')}
                        </Button>
                        <Button
                            variant="danger"
                            loading={busy === 'disconnect'}
                            onClick={() =>
                                visit(
                                    'disconnect',
                                    tiktok.disconnect().url,
                                    'delete',
                                    undefined,
                                    () => setConfirmDisconnect(false),
                                )
                            }
                        >
                            {t('tiktok.page.disconnect')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}

const APPROVAL_TONE: Record<ApprovalStatus, BadgeTone> = {
    approved: 'success',
    pending: 'info',
    not_applied: 'neutral',
};

function ApprovalList({ status }: { status: TikTokStatus }) {
    const t = useT();
    const rows: [string, ApprovalStatus][] = [
        ['approval_comments', status.approvals.comments],
        ['approval_dm', status.approvals.dm],
    ];

    return (
        <ul className="flex flex-col gap-2">
            {rows.map(([key, value]) => (
                <li
                    key={key}
                    className="flex items-center justify-between gap-3"
                >
                    <span className="text-body-sm text-primary">
                        {t(`tiktok.page.${key}`)}
                    </span>
                    <Badge tone={APPROVAL_TONE[value]} size="sm" dot>
                        {t(`tiktok.page.status_${value}`)}
                    </Badge>
                </li>
            ))}
        </ul>
    );
}

function HealthRow({
    ok,
    label,
    value,
}: {
    ok: boolean | null;
    label: string;
    value: string;
}) {
    const Icon = ok === null ? Clock : ok ? CheckCircle2 : XCircle;

    return (
        <li className="flex items-start gap-2">
            <Icon
                className={cn(
                    'mt-0.5 size-4 shrink-0',
                    ok === null
                        ? 'text-info-text'
                        : ok
                          ? 'text-success-text'
                          : 'text-danger-text',
                )}
                aria-hidden
            />
            <div className="min-w-0">
                <p className="text-body-sm font-medium text-primary">{label}</p>
                <p className="text-caption text-secondary">{value}</p>
            </div>
        </li>
    );
}

function HealthCard({
    status,
}: {
    status: TikTokStatus & { channel: NonNullable<TikTokStatus['channel']> };
}) {
    const t = useT();
    const c = status.channel;
    const tokenOk = c.status !== 'needs_reauth' && c.status !== 'error';

    return (
        <Card>
            <CardHeader>
                <CardTitle>{t('tiktok.page.health')}</CardTitle>
            </CardHeader>
            <CardContent>
                <ul className="flex flex-col gap-3">
                    <HealthRow
                        ok={tokenOk}
                        label={t('tiktok.page.token')}
                        value={t(
                            tokenOk
                                ? 'tiktok.page.token_ok'
                                : 'tiktok.page.token_bad',
                        )}
                    />
                    <HealthRow
                        ok={c.webhook_subscribed ? true : null}
                        label={t('tiktok.page.webhook')}
                        value={t(
                            c.webhook_subscribed
                                ? 'tiktok.page.webhook_ok'
                                : 'tiktok.page.webhook_pending',
                        )}
                    />
                    <HealthRow
                        ok={status.dm_enabled ? true : null}
                        label={t('tiktok.page.dm_review')}
                        value={
                            status.dm_enabled
                                ? t('tiktok.card.dm_on')
                                : t('tiktok.connect.done_dm_desc')
                        }
                    />
                </ul>
            </CardContent>
        </Card>
    );
}

function CommentRow({ comment: c }: { comment: TikTokComment }) {
    const t = useT();
    const [open, setOpen] = React.useState(false);
    const [text, setText] = React.useState('');
    const [busy, setBusy] = React.useState<'reply' | 'hide' | 'suggest' | null>(
        null,
    );
    const [suggestError, setSuggestError] = React.useState(false);

    const send = () => {
        setBusy('reply');
        router.post(
            comments.reply(c.id).url,
            { text },
            {
                preserveScroll: true,
                onFinish: () => setBusy(null),
                onSuccess: () => setOpen(false),
            },
        );
    };
    const toggleHide = () => {
        setBusy('hide');
        router.post(
            comments.hide(c.id).url,
            { hidden: !c.is_hidden },
            { preserveScroll: true, onFinish: () => setBusy(null) },
        );
    };
    const suggest = async () => {
        setBusy('suggest');
        setSuggestError(false);

        try {
            const res = await fetch(comments.suggest(c.id).url, {
                method: 'POST',
                credentials: 'same-origin',
                headers: {
                    Accept: 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                    'X-XSRF-TOKEN': xsrf(),
                },
            });

            if (!res.ok) {
                throw new Error(String(res.status));
            }

            const json = (await res.json()) as { data: { text: string } };
            setText(json.data.text);
            setOpen(true);
        } catch {
            setSuggestError(true);
        } finally {
            setBusy(null);
        }
    };

    const stateBadge: { tone: BadgeTone; label: string } | null = c.deleted
        ? { tone: 'neutral', label: t('tiktok.page.deleted') }
        : c.state === 'failed'
          ? { tone: 'danger', label: t('tiktok.page.failed') }
          : c.state === 'sending'
            ? { tone: 'info', label: t('tiktok.page.sending') }
            : c.state === 'replied'
              ? {
                    tone: c.public_reply?.by === 'ai' ? 'ai' : 'success',
                    label: t(
                        c.public_reply?.by === 'ai'
                            ? 'tiktok.page.replied_by_ai'
                            : 'tiktok.page.replied_by_agent',
                    ),
                }
              : null;
    const canAct = !c.deleted;

    return (
        <li className={cn('flex gap-3 p-4', c.is_hidden && 'opacity-70')}>
            <Avatar
                name={c.author.name ?? t('tiktok.unknown_user')}
                size="md"
                channel="tiktok"
            />
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="text-body-sm font-medium text-primary">
                        {c.author.name ?? t('tiktok.unknown_user')}
                    </span>
                    {c.commented_at ? (
                        <span className="text-caption text-tertiary">
                            {formatRelative(c.commented_at)}
                        </span>
                    ) : null}
                    {c.is_hidden ? (
                        <Badge tone="warning" size="sm">
                            {t('tiktok.page.hidden')}
                        </Badge>
                    ) : null}
                    {stateBadge ? (
                        <Badge tone={stateBadge.tone} size="sm">
                            {stateBadge.label}
                        </Badge>
                    ) : null}
                </div>
                <p className="text-body [overflow-wrap:anywhere] text-primary">
                    {c.text}
                </p>
                {c.video.caption ? (
                    <p className="flex items-center gap-1 text-caption text-secondary">
                        <span className="truncate">
                            {t('tiktok.page.video')}: {c.video.caption}
                        </span>
                        {c.video.share_url ? (
                            <a
                                href={c.video.share_url}
                                target="_blank"
                                rel="noreferrer"
                                className="shrink-0 text-link"
                                aria-label={t('tiktok.page.open_video')}
                            >
                                <ExternalLink className="size-3.5" />
                            </a>
                        ) : null}
                    </p>
                ) : null}
                {c.public_reply ? (
                    <p className="rounded-md bg-subtle px-3 py-2 text-body-sm [overflow-wrap:anywhere] text-primary">
                        {c.public_reply.text}
                    </p>
                ) : null}
                {c.error && c.state === 'failed' ? (
                    <p className="text-caption text-danger-text">{c.error}</p>
                ) : null}
                {suggestError ? (
                    <p className="text-caption text-danger-text">
                        {t('tiktok.errors.ai_unavailable')}
                    </p>
                ) : null}

                {open ? (
                    <div className="flex flex-col gap-2 pt-1">
                        <Textarea
                            value={text}
                            onChange={(e) => setText(e.target.value)}
                            placeholder={t('tiktok.page.reply_placeholder')}
                            maxLength={1200}
                            rows={2}
                            autoResize
                        />
                        <div className="flex justify-end gap-2">
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setOpen(false)}
                            >
                                {t('tiktok.connect.cancel')}
                            </Button>
                            <Button
                                size="sm"
                                loading={busy === 'reply'}
                                disabled={text.trim() === ''}
                                onClick={send}
                            >
                                {t('tiktok.page.send')}
                            </Button>
                        </div>
                    </div>
                ) : canAct ? (
                    <div className="flex flex-wrap gap-1 pt-1">
                        {c.public_reply === null ? (
                            <>
                                <Button
                                    variant="ghost"
                                    size="xs"
                                    onClick={() => setOpen(true)}
                                >
                                    {t('tiktok.page.reply')}
                                </Button>
                                <Button
                                    variant="ai-subtle"
                                    size="xs"
                                    leadingIcon={<Sparkles />}
                                    loading={busy === 'suggest'}
                                    onClick={() => void suggest()}
                                >
                                    {t('tiktok.page.suggest')}
                                </Button>
                            </>
                        ) : null}
                        <Button
                            variant="ghost"
                            size="xs"
                            leadingIcon={c.is_hidden ? <Eye /> : <EyeOff />}
                            loading={busy === 'hide'}
                            onClick={toggleHide}
                        >
                            {t(
                                c.is_hidden
                                    ? 'tiktok.page.unhide'
                                    : 'tiktok.page.hide',
                            )}
                        </Button>
                    </div>
                ) : null}
            </div>
        </li>
    );
}
