import { Check, Lock, Plus, ShieldCheck, Zap } from 'lucide-react';
import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ChannelLogo } from '@/components/ui/channel-icon';
import type { ChannelKind } from '@/components/ui/channel-icon';
import { Progress } from '@/components/ui/progress';
import { useT } from '@/i18n';
import { cn } from '@/lib/utils';
import channelRoutes from '@/routes/channels';
import type { MetaConfig, Usage, UsageItem } from './types';

/**
 * TikTok card slot: owned by the TikTok feature (`@/components/tiktok/tiktok-channel-card`, default export, no
 * props). Resolved at build time so a missing module falls back to the Figma "coming soon" card.
 */
const tiktokModules = import.meta.glob<{ default: React.ComponentType }>(
    '../tiktok/tiktok-channel-card.tsx',
    { eager: true },
);
const TikTokChannelCard: React.ComponentType | null =
    Object.values(tiktokModules)[0]?.default ?? null;

function AddCard({
    kind,
    title,
    subtitle,
    method,
    usage,
    action,
    className,
    children,
}: {
    kind: ChannelKind;
    title: string;
    subtitle: string;
    method: string;
    usage?: { item: UsageItem; label: string; full: boolean } | null;
    action?: React.ReactNode;
    className?: string;
    children?: React.ReactNode;
}) {
    const t = useT();
    const pct = usage?.item.limit
        ? Math.min(100, Math.round((usage.item.used / usage.item.limit) * 100))
        : 0;
    return (
        <div
            className={cn(
                'flex min-h-60 flex-col gap-3 rounded-lg border border-default bg-surface p-4',
                className,
            )}
        >
            <div className="flex items-start gap-3">
                <ChannelLogo channel={kind} size={40} />
                <div className="min-w-0">
                    <p className="text-title text-primary">{title}</p>
                    <p className="text-body-sm text-secondary">{subtitle}</p>
                </div>
            </div>
            <p className="text-body-sm text-secondary">{method}</p>
            {children}
            <div className="mt-auto flex flex-col gap-3">
                {usage ? (
                    <div className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between text-label-sm">
                            <span className="text-primary">
                                {t('channels.add.usage')}
                            </span>
                            <span className="text-secondary tabular">
                                {usage.label}
                            </span>
                        </div>
                        <Progress
                            value={pct}
                            tone={usage.full ? 'warning' : 'brand'}
                            size="sm"
                        />
                    </div>
                ) : null}
                {action}
            </div>
        </div>
    );
}

export function AddChannelCards({
    usage,
    meta,
    onWhatsapp,
}: {
    usage: Usage | undefined;
    meta: MetaConfig;
    onWhatsapp: () => void;
}) {
    const t = useT();
    const usageOf = (item: UsageItem | undefined, pages = false) => {
        if (!item) return null;
        const label =
            item.limit === null
                ? t('channels.add.used_unlimited', { used: item.used })
                : t(pages ? 'channels.add.used_pages' : 'channels.add.used', {
                      used: item.used,
                      limit: item.limit,
                  });
        return {
            item,
            label,
            full: item.limit !== null && item.used >= item.limit,
        };
    };
    const fb = usageOf(usage?.fb_pages, true);
    const ig = usageOf(usage?.ig_accounts);
    const wa = usageOf(usage?.wa_numbers);

    const connect = (
        href: string,
        enabled: boolean,
        label = t('channels.add.connect'),
        full = false,
    ) => (
        <Button
            variant="secondary"
            size="sm"
            className="self-start"
            disabled={!enabled || full}
            title={enabled ? undefined : t('channels.add.not_configured')}
            onClick={() => {
                window.location.href = href;
            }}
        >
            <Plus aria-hidden />
            {label}
        </Button>
    );

    return (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            <AddCard
                kind="facebook"
                title={t('channels.add.facebook.title')}
                subtitle={t('channels.add.facebook.subtitle')}
                method={t('channels.add.facebook.method')}
                usage={fb}
                action={connect(
                    channelRoutes.facebook.connect().url,
                    meta.facebook,
                    undefined,
                    fb?.full,
                )}
            />
            <AddCard
                kind="instagram"
                title={t('channels.add.instagram.title')}
                subtitle={t('channels.add.instagram.subtitle')}
                method={t('channels.add.instagram.method')}
                usage={ig}
                action={connect(
                    channelRoutes.instagram.connect().url,
                    meta.instagram,
                    undefined,
                    ig?.full,
                )}
            />
            <AddCard
                kind="whatsapp"
                title={t('channels.add.whatsapp.title')}
                subtitle={t('channels.add.whatsapp.subtitle')}
                method={t('channels.add.whatsapp.method')}
                usage={wa}
                action={
                    <Button
                        variant="secondary"
                        size="sm"
                        className="self-start"
                        onClick={onWhatsapp}
                        disabled={wa?.full}
                    >
                        <Plus aria-hidden />
                        {t('channels.add.add_number')}
                    </Button>
                }
            />
            {TikTokChannelCard ? (
                <TikTokChannelCard />
            ) : (
                <AddCard
                    kind="tiktok"
                    title={t('channels.add.tiktok.title')}
                    subtitle={t('channels.add.tiktok.subtitle')}
                    method={t('channels.add.tiktok.method')}
                    action={
                        <span className="inline-flex items-center gap-1 text-label-sm text-tertiary">
                            <Check aria-hidden className="size-4" />
                            {t('channels.add.tiktok.soon')}
                        </span>
                    }
                >
                    <div className="flex flex-col items-start gap-1.5">
                        <Badge tone="success" size="sm" dot>
                            {t('channels.add.tiktok.soon')}
                        </Badge>
                    </div>
                </AddCard>
            )}
            <div className="flex min-h-60 flex-col gap-3 rounded-lg border border-dashed border-brand bg-brand-subtle/40 p-4">
                <div className="flex items-start gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-surface text-brand-text">
                        <ShieldCheck aria-hidden className="size-5" />
                    </span>
                    <div>
                        <p className="text-title text-primary">
                            {t('channels.add.upgrade.title')}
                        </p>
                        <p className="inline-flex items-center gap-1 text-label-sm text-brand-text">
                            <Lock aria-hidden className="size-3" />
                            {t('channels.add.upgrade.plan')}
                        </p>
                    </div>
                </div>
                <p className="text-body-sm text-secondary">
                    {t('channels.add.upgrade.body')}
                </p>
                <Button
                    size="sm"
                    className="mt-auto"
                    onClick={() => {
                        window.location.href = '/billing';
                    }}
                >
                    <Zap aria-hidden />
                    {t('channels.add.upgrade.cta')}
                </Button>
            </div>
        </div>
    );
}

export function planChip(
    usage: Usage | undefined,
    t: ReturnType<typeof useT>,
): string | null {
    if (!usage?.plan) return null;
    const limit = usage.fb_pages.limit;
    return limit !== null
        ? t('channels.add.plan_chip_limit', { plan: usage.plan, count: limit })
        : t('channels.add.plan_chip', { plan: usage.plan });
}
