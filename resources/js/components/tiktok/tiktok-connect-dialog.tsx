import { Link } from '@inertiajs/react';
import {
    ArrowRight,
    Check,
    CheckCircle2,
    Clock,
    Info,
    MessageCircle,
    Play,
} from 'lucide-react';
import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import type { BadgeTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ChannelLogo } from '@/components/ui/channel-icon';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogTitle,
} from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { useT } from '@/i18n';
import { formatNumber, formatRelative } from '@/lib/format';
import { cn } from '@/lib/utils';
import { connect as connectRoute, index as tiktokIndex } from '@/routes/tiktok';
import { index as tutorialsIndex } from '@/routes/workspace/tutorials';
import { handle, isConnected } from './types';
import type { ApprovalStatus, TikTokStatus } from './types';

type Step = 'explain' | 'login' | 'result';
const STEPS: Step[] = ['explain', 'login', 'result'];

/** Figma 11 Channels · Connect TikTok: the custom 22px step row (current = brand, done = success). */
function StepRow({ current, done }: { current: Step; done?: boolean }) {
    const t = useT();
    const idx = STEPS.indexOf(current);

    return (
        <ol
            className="flex items-center gap-2 px-6 pb-4"
            aria-label={t('tiktok.connect.title')}
        >
            {STEPS.map((s, i) => {
                const complete = done || i < idx;
                const active = !done && i === idx;

                return (
                    <React.Fragment key={s}>
                        {i > 0 ? (
                            <li
                                aria-hidden
                                className={cn(
                                    'h-0 flex-1 border-t',
                                    complete
                                        ? 'border-success'
                                        : 'border-default',
                                )}
                            />
                        ) : null}
                        <li
                            className="flex items-center gap-2"
                            aria-current={active ? 'step' : undefined}
                        >
                            <span
                                className={cn(
                                    'flex size-[22px] shrink-0 items-center justify-center rounded-full text-label-sm font-medium',
                                    complete
                                        ? 'bg-success text-on-brand'
                                        : active
                                          ? 'bg-brand text-on-brand'
                                          : 'bg-muted text-secondary',
                                )}
                            >
                                {complete ? (
                                    <Check className="size-3" strokeWidth={3} />
                                ) : (
                                    formatNumber(i + 1)
                                )}
                            </span>
                            <span
                                className={cn(
                                    'text-label-sm font-medium',
                                    active ? 'text-primary' : 'text-secondary',
                                )}
                            >
                                {t(`tiktok.connect.step_${s}`)}
                            </span>
                        </li>
                    </React.Fragment>
                );
            })}
        </ol>
    );
}

function Header({ title, subtitle }: { title: string; subtitle: string }) {
    return (
        <div className="flex items-center gap-3 ps-6 pe-16 pt-5 pb-4">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-subtle">
                <ChannelLogo channel="tiktok" size={26} plate={false} />
            </span>
            <div className="min-w-0">
                <DialogTitle>{title}</DialogTitle>
                <DialogDescription className="text-body-sm">
                    {subtitle}
                </DialogDescription>
            </div>
        </div>
    );
}

/** Capability badge, driven by the real TikTok approval status (never claims "available" before approval). */
function approvalBadge(
    status: ApprovalStatus,
    enabled: boolean,
    kind: 'comments' | 'dm',
): { tone: BadgeTone; key: string } {
    if (kind === 'comments') {
        return status === 'approved'
            ? { tone: 'success', key: 'badge_available' }
            : { tone: 'warning', key: 'badge_pending' };
    }

    if (enabled) {
        return { tone: 'success', key: 'badge_on' };
    }

    return status === 'not_applied'
        ? { tone: 'neutral', key: 'badge_soon' }
        : { tone: 'info', key: 'badge_review' };
}

export interface TikTokConnectDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    status: TikTokStatus | null;
    /** Show the "connected" result step (after the OAuth callback). */
    result?: boolean;
    /** Called by "back to channels" in the result step (defaults to closing). */
    onBack?: () => void;
    /** Toggle for "tell me when DMs are on" (result step). */
    onNotifyChange?: (value: boolean) => void;
}

/**
 * Figma 11 Channels · Connect TikTok — 1 Explainer (41:1731) and 2 Connected, DMs pending review (41:1864).
 * The middle "TikTok login" step happens on tiktok.com (full-page redirect to GET /tiktok/connect).
 */
export function TikTokConnectDialog({
    open,
    onOpenChange,
    status,
    result = false,
    onBack,
    onNotifyChange,
}: TikTokConnectDialogProps) {
    const t = useT();
    const connected = result && isConnected(status);

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                size="md"
                className="max-w-[600px]"
                closeLabel={t('tiktok.connect.cancel')}
            >
                {connected ? (
                    <ResultStep
                        status={status}
                        onBack={onBack ?? (() => onOpenChange(false))}
                        onNotifyChange={onNotifyChange}
                    />
                ) : (
                    <ExplainStep
                        status={status}
                        onCancel={() => onOpenChange(false)}
                    />
                )}
            </DialogContent>
        </Dialog>
    );
}

function ExplainStep({
    status,
    onCancel,
}: {
    status: TikTokStatus | null;
    onCancel: () => void;
}) {
    const t = useT();
    const comments = approvalBadge(
        status?.approvals.comments ?? 'pending',
        true,
        'comments',
    );
    const dm = approvalBadge(
        status?.approvals.dm ?? 'pending',
        !!status?.dm_enabled,
        'dm',
    );
    const rows: {
        title: string;
        desc: string;
        tone: BadgeTone;
        badge: string;
    }[] = [
        {
            title: 'cap_comments',
            desc: 'cap_comments_desc',
            tone: comments.tone,
            badge: comments.key,
        },
        { title: 'cap_dm', desc: 'cap_dm_desc', tone: dm.tone, badge: dm.key },
        {
            title: 'cap_c2dm',
            desc: 'cap_c2dm_desc',
            tone: 'neutral',
            badge: 'badge_unavailable',
        },
        {
            title: 'cap_ads',
            desc: 'cap_ads_desc',
            tone: 'neutral',
            badge: 'badge_soon',
        },
    ];
    const configured = status?.configured ?? true;

    return (
        <>
            <Header
                title={t('tiktok.connect.title')}
                subtitle={t('tiktok.connect.subtitle')}
            />
            <StepRow current="explain" />
            <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-6 pt-2 pb-5">
                <ul className="overflow-hidden rounded-lg border border-default">
                    {rows.map((r) => (
                        <li
                            key={r.title}
                            className="flex items-center gap-3 border-b border-subtle px-4 py-3 last:border-b-0"
                        >
                            <div className="min-w-0 flex-1">
                                <p className="text-body-sm font-medium text-primary">
                                    {t(`tiktok.connect.${r.title}`)}
                                </p>
                                <p className="text-caption text-secondary">
                                    {t(`tiktok.connect.${r.desc}`)}
                                </p>
                            </div>
                            <Badge tone={r.tone} size="sm" dot>
                                {t(`tiktok.connect.${r.badge}`)}
                            </Badge>
                        </li>
                    ))}
                </ul>
                <p
                    className={cn(
                        'flex gap-2 rounded-md p-3 text-caption',
                        configured
                            ? 'bg-info-subtle text-info-text'
                            : 'bg-warning-subtle text-warning-text',
                    )}
                >
                    <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
                    <span>
                        {t(
                            configured
                                ? 'tiktok.connect.note'
                                : 'tiktok.connect.not_configured',
                        )}
                    </span>
                </p>
            </div>
            <DialogFooter className="items-center sm:justify-between">
                <Link
                    href={tutorialsIndex().url}
                    className="inline-flex items-center gap-1.5 self-start text-label-sm font-medium text-brand-text hover:underline sm:self-auto"
                >
                    <Play className="size-4" aria-hidden />
                    {t('tiktok.connect.watch')}
                </Link>
                <div className="flex w-full flex-col-reverse gap-2 sm:w-auto sm:flex-row">
                    <Button
                        variant="ghost"
                        className="w-full sm:w-auto"
                        onClick={onCancel}
                    >
                        {t('tiktok.connect.cancel')}
                    </Button>
                    {configured ? (
                        <Button asChild className="w-full sm:w-auto">
                            <a href={connectRoute().url}>
                                <ArrowRight />
                                {t('tiktok.connect.continue')}
                            </a>
                        </Button>
                    ) : (
                        <Button
                            disabled
                            className="w-full sm:w-auto"
                            leadingIcon={<ArrowRight />}
                        >
                            {t('tiktok.connect.continue')}
                        </Button>
                    )}
                </div>
            </DialogFooter>
        </>
    );
}

function ResultStep({
    status,
    onBack,
    onNotifyChange,
}: {
    status: TikTokStatus;
    onBack: () => void;
    onNotifyChange?: (v: boolean) => void;
}) {
    const t = useT();
    const channel = status.channel!;
    const [notify, setNotify] = React.useState(
        channel.settings.notify_dm_available,
    );
    const commentsLive = status.approvals.comments === 'approved';

    return (
        <>
            <Header
                title={t('tiktok.connect.done_title', {
                    name: handle(channel),
                })}
                subtitle={t(
                    status.dm_enabled
                        ? 'tiktok.connect.done_subtitle_dm'
                        : 'tiktok.connect.done_subtitle',
                )}
            />
            <StepRow current="result" done />
            <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-6 pt-2 pb-5">
                <div className="flex flex-col gap-3 sm:flex-row">
                    <div
                        className={cn(
                            'flex flex-1 flex-col gap-2 rounded-lg p-4',
                            commentsLive
                                ? 'bg-success-subtle'
                                : 'bg-warning-subtle',
                        )}
                    >
                        <p className="flex items-center gap-2 text-body-sm font-medium text-primary">
                            {commentsLive ? (
                                <CheckCircle2
                                    className="size-4 text-success-text"
                                    aria-hidden
                                />
                            ) : (
                                <Clock
                                    className="size-4 text-warning-text"
                                    aria-hidden
                                />
                            )}
                            {t('tiktok.connect.done_comments')}
                        </p>
                        <p
                            className={cn(
                                'text-caption',
                                commentsLive
                                    ? 'text-success-text'
                                    : 'text-warning-text',
                            )}
                        >
                            {!commentsLive
                                ? t('tiktok.card.comments_pending')
                                : channel.last_comment_at
                                  ? t('tiktok.connect.done_comments_desc', {
                                        time: formatRelative(
                                            channel.last_comment_at,
                                        ),
                                    })
                                  : t('tiktok.connect.done_comments_none')}
                        </p>
                    </div>
                    <div
                        className={cn(
                            'flex flex-1 flex-col gap-2 rounded-lg p-4',
                            status.dm_enabled
                                ? 'bg-success-subtle'
                                : 'bg-info-subtle',
                        )}
                    >
                        <p className="flex items-center gap-2 text-body-sm font-medium text-primary">
                            {status.dm_enabled ? (
                                <CheckCircle2
                                    className="size-4 text-success-text"
                                    aria-hidden
                                />
                            ) : (
                                <Clock
                                    className="size-4 text-info-text"
                                    aria-hidden
                                />
                            )}
                            {t('tiktok.connect.done_dm')}
                        </p>
                        <p
                            className={cn(
                                'text-caption',
                                status.dm_enabled
                                    ? 'text-success-text'
                                    : 'text-info-text',
                            )}
                        >
                            {t(
                                status.dm_enabled
                                    ? 'tiktok.connect.done_dm_on'
                                    : 'tiktok.connect.done_dm_desc',
                            )}
                        </p>
                    </div>
                </div>
                {status.dm_enabled ? null : (
                    <Switch
                        size="sm"
                        checked={notify}
                        onCheckedChange={(v) => {
                            setNotify(v);
                            onNotifyChange?.(v);
                        }}
                        label={t('tiktok.connect.notify')}
                    />
                )}
            </div>
            <DialogFooter>
                <Button variant="secondary" onClick={onBack}>
                    {t('tiktok.connect.back')}
                </Button>
                <Button asChild>
                    <Link href={tiktokIndex().url}>
                        <MessageCircle />
                        {t('tiktok.connect.view_comments')}
                    </Link>
                </Button>
            </DialogFooter>
        </>
    );
}
