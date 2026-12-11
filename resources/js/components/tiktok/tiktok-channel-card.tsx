import { Link } from '@inertiajs/react';
import { AlertTriangle, Check, Plus, RotateCw } from 'lucide-react';
import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ChannelLogo } from '@/components/ui/channel-icon';
import { Skeleton } from '@/components/ui/skeleton';
import { useT } from '@/i18n';
import { connect as connectRoute, index as tiktokIndex } from '@/routes/tiktok';
import { TikTokConnectDialog } from './tiktok-connect-dialog';
import { handle, isConnected } from './types';
import { useTikTokStatus } from './use-tiktok-status';

/**
 * TikTok tile for the Channels overview (Figma 11 Channels · add card 37:48787). Self-contained: loads
 * GET /tiktok/status, opens the connect explainer (41:1731) and links to /tiktok when connected.
 */
export default function TikTokChannelCard() {
    const t = useT();
    const { data, loading, error, reload } = useTikTokStatus();
    const [open, setOpen] = React.useState(false);

    const shell =
        'flex flex-col gap-3 rounded-lg border border-default bg-surface p-4';

    if (loading && !data) {
        return (
            <div className={shell} aria-busy="true">
                <div className="flex items-center gap-3">
                    <Skeleton className="size-10 rounded-md" />
                    <div className="flex flex-1 flex-col gap-1.5">
                        <Skeleton className="h-4 w-20" />
                        <Skeleton className="h-3 w-32" />
                    </div>
                </div>
                <Skeleton className="h-3 w-28" />
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-8 w-full" />
            </div>
        );
    }

    const connected = isConnected(data);
    const needsReauth = connected && data.channel.status === 'needs_reauth';
    const commentsApproved = data?.approvals.comments === 'approved';

    return (
        <div className={shell}>
            <div className="flex items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-subtle">
                    <ChannelLogo channel="tiktok" size={24} plate={false} />
                </span>
                <div className="min-w-0">
                    <p className="truncate font-sans text-body font-medium text-primary">
                        {connected ? handle(data.channel) : t('tiktok.name')}
                    </p>
                    <p className="truncate text-caption text-secondary">
                        {t('tiktok.card.subtitle')}
                    </p>
                </div>
            </div>

            <p className="text-caption text-secondary">
                {t('tiktok.card.login')}
            </p>

            {error ? (
                <p
                    className="flex items-center gap-1.5 text-caption text-danger-text"
                    role="alert"
                >
                    <AlertTriangle className="size-3.5" aria-hidden />
                    {t('tiktok.card.load_error')}
                </p>
            ) : (
                <div className="flex flex-wrap gap-1.5">
                    {needsReauth ? (
                        <Badge tone="danger" size="sm" dot>
                            {t('tiktok.card.needs_reauth')}
                        </Badge>
                    ) : (
                        <Badge
                            tone={commentsApproved ? 'success' : 'warning'}
                            size="sm"
                            dot
                        >
                            {t(
                                commentsApproved
                                    ? 'tiktok.card.comments_on'
                                    : 'tiktok.card.comments_pending',
                            )}
                        </Badge>
                    )}
                    {data?.dm_enabled ? (
                        <Badge tone="success" size="sm" dot>
                            {t('tiktok.card.dm_on')}
                        </Badge>
                    ) : (
                        <Badge
                            tone={
                                data?.approvals.dm === 'not_applied'
                                    ? 'neutral'
                                    : 'info'
                            }
                            size="sm"
                            dot
                        >
                            {t(
                                data?.approvals.dm === 'not_applied'
                                    ? 'tiktok.card.dm_soon'
                                    : 'tiktok.card.dm_review',
                            )}
                        </Badge>
                    )}
                </div>
            )}

            <div className="mt-auto">
                {error ? (
                    <Button
                        variant="secondary"
                        size="sm"
                        className="w-full"
                        leadingIcon={<RotateCw />}
                        onClick={() => void reload()}
                    >
                        {t('tiktok.card.retry')}
                    </Button>
                ) : needsReauth ? (
                    <Button
                        variant="secondary"
                        size="sm"
                        className="w-full"
                        asChild
                    >
                        <a href={connectRoute().url}>
                            <RotateCw />
                            {t('tiktok.card.reconnect')}
                        </a>
                    </Button>
                ) : connected ? (
                    <Button
                        variant="ghost"
                        size="sm"
                        className="w-full text-disabled"
                        asChild
                    >
                        <Link href={tiktokIndex().url}>
                            <Check />
                            {t('tiktok.card.connected')}
                        </Link>
                    </Button>
                ) : (
                    <Button
                        variant="secondary"
                        size="sm"
                        className="w-full"
                        leadingIcon={<Plus />}
                        onClick={() => setOpen(true)}
                    >
                        {t('tiktok.card.connect')}
                    </Button>
                )}
            </div>

            <TikTokConnectDialog
                open={open}
                onOpenChange={setOpen}
                status={data}
            />
        </div>
    );
}
