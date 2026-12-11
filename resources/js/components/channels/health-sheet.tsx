import { router } from '@inertiajs/react';
import { RefreshCw } from 'lucide-react';
import * as React from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ChannelLogo } from '@/components/ui/channel-icon';
import {
    Sheet,
    SheetBody,
    SheetContent,
    SheetDescription,
    SheetFooter,
    SheetHeader,
    SheetTitle,
} from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { useT } from '@/i18n';
import { formatRelative } from '@/lib/format';
import channelRoutes from '@/routes/channels';
import {
    channelKind,
    channelTitle,
    HealthChip,
    StateBadge,
    useChannelSubtitle,
} from './channel-meta';
import type { Channel } from './types';

/** Manage sheet: health checks, AI toggle, account facts, re-check, reconnect / disconnect. */
export function HealthSheet({
    channel,
    onOpenChange,
    onReconnect,
    onDisconnect,
}: {
    channel: Channel | null;
    onOpenChange: (open: boolean) => void;
    onReconnect: (c: Channel) => void;
    onDisconnect: (c: Channel) => void;
}) {
    const t = useT();
    const subtitle = useChannelSubtitle();
    const [checking, setChecking] = React.useState(false);
    const c = channel;

    return (
        <Sheet open={c !== null} onOpenChange={onOpenChange}>
            <SheetContent width="md" closeLabel={t('core.common.close')}>
                {c ? (
                    <>
                        <SheetHeader>
                            <div className="flex items-center gap-3">
                                <ChannelLogo
                                    channel={channelKind(c)}
                                    size={40}
                                />
                                <div className="min-w-0">
                                    <SheetTitle className="truncate">
                                        {channelTitle(c)}
                                    </SheetTitle>
                                    <SheetDescription>
                                        {subtitle(c)}
                                    </SheetDescription>
                                </div>
                            </div>
                        </SheetHeader>
                        <SheetBody className="flex flex-col gap-5">
                            <section className="flex flex-col gap-2">
                                <div className="flex items-center justify-between">
                                    <h3 className="text-title text-primary">
                                        {t('channels.sheet.title')}
                                    </h3>
                                    <StateBadge state={c.health.state} />
                                </div>
                                <p className="text-caption text-tertiary">
                                    {c.health.checked_at
                                        ? t('channels.sheet.checked_at', {
                                              time: formatRelative(
                                                  c.health.checked_at,
                                              ),
                                          })
                                        : t('channels.sheet.never_checked')}
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                    {c.health.checks.map((k) => (
                                        <HealthChip
                                            key={k.key}
                                            status={k.status}
                                        >
                                            {k.key === 'quality'
                                                ? t('channels.checks.quality', {
                                                      value: t(
                                                          `channels.checks.quality_values.${k.value ?? 'UNKNOWN'}`,
                                                      ),
                                                  })
                                                : t(
                                                      `channels.checks.${k.key}${k.status === 'fail' && (k.key === 'token' || k.key === 'webhook') ? '_fail' : ''}`,
                                                  )}
                                        </HealthChip>
                                    ))}
                                </div>
                                {c.health.issue ? (
                                    <Alert
                                        type={
                                            c.health.state === 'broken'
                                                ? 'error'
                                                : 'warning'
                                        }
                                        description={t(
                                            `channels.sheet.issues.${c.health.issue}`,
                                        )}
                                    />
                                ) : null}
                                {c.health.missing_scopes.length > 0 ? (
                                    <p className="text-body-sm text-secondary">
                                        {t('channels.sheet.missing_scopes', {
                                            list: c.health.missing_scopes.join(
                                                ', ',
                                            ),
                                        })}
                                    </p>
                                ) : null}
                            </section>

                            <section className="rounded-lg border border-default p-4">
                                <Switch
                                    checked={c.ai_enabled}
                                    tone="ai"
                                    label={t('channels.sheet.ai')}
                                    description={t('channels.sheet.ai_hint')}
                                    onCheckedChange={(v) =>
                                        router.patch(
                                            channelRoutes.update(c.id).url,
                                            { ai_enabled: v },
                                            { preserveScroll: true },
                                        )
                                    }
                                />
                            </section>

                            <section className="flex flex-col gap-2 text-body-sm">
                                <h3 className="text-title text-primary">
                                    {t('channels.sheet.account')}
                                </h3>
                                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
                                    <dt className="text-tertiary">ID</dt>
                                    <dd className="font-mono-id text-secondary">
                                        {c.external_id}
                                    </dd>
                                    {c.type === 'whatsapp' ? (
                                        <>
                                            <dt className="text-tertiary">
                                                {t('channels.sheet.quality')}
                                            </dt>
                                            <dd className="text-secondary">
                                                {t(
                                                    `channels.checks.quality_values.${(c.settings.quality_rating as string) ?? 'UNKNOWN'}`,
                                                )}
                                            </dd>
                                            {c.settings.messaging_tier ? (
                                                <>
                                                    <dt className="text-tertiary">
                                                        {t(
                                                            'channels.sheet.tier',
                                                        )}
                                                    </dt>
                                                    <dd className="text-secondary">
                                                        {scalarText(
                                                            c.settings
                                                                .messaging_tier,
                                                        )}
                                                    </dd>
                                                </>
                                            ) : null}
                                        </>
                                    ) : null}
                                </dl>
                                {c.connected_by && c.connected_at ? (
                                    <p className="text-caption text-tertiary">
                                        {t('channels.sheet.connected_by', {
                                            name: c.connected_by.name,
                                            time: formatRelative(
                                                c.connected_at,
                                            ),
                                        })}
                                    </p>
                                ) : null}
                                {c.token_expires_at ? (
                                    <p className="text-caption text-tertiary">
                                        {t('channels.sheet.token_expires', {
                                            time: formatRelative(
                                                c.token_expires_at,
                                            ),
                                        })}
                                    </p>
                                ) : null}
                                {c.last_error ? (
                                    <Alert
                                        type="neutral"
                                        title={t('channels.sheet.last_error')}
                                        description={
                                            <span className="break-all">
                                                {c.last_error}
                                            </span>
                                        }
                                    />
                                ) : null}
                            </section>
                        </SheetBody>
                        <SheetFooter className="flex flex-wrap justify-between gap-2">
                            <Button
                                variant="danger-ghost"
                                onClick={() => onDisconnect(c)}
                            >
                                {t('channels.menu.disconnect')}
                            </Button>
                            <div className="flex gap-2">
                                <Button
                                    variant="secondary"
                                    loading={checking}
                                    onClick={() =>
                                        router.post(
                                            channelRoutes.health(c.id).url,
                                            {},
                                            {
                                                preserveScroll: true,
                                                onStart: () =>
                                                    setChecking(true),
                                                onFinish: () =>
                                                    setChecking(false),
                                            },
                                        )
                                    }
                                >
                                    <RefreshCw aria-hidden />
                                    {t('channels.menu.check_now')}
                                </Button>
                                {c.health.state === 'broken' ? (
                                    <Button
                                        variant="danger"
                                        onClick={() => onReconnect(c)}
                                    >
                                        {t('channels.table.reconnect')}
                                    </Button>
                                ) : null}
                            </div>
                        </SheetFooter>
                    </>
                ) : null}
            </SheetContent>
        </Sheet>
    );
}

/** Renders a settings value that Meta reports as a string or number; anything else shows a dash. */
function scalarText(v: unknown): string {
    return typeof v === 'string' || typeof v === 'number' ? String(v) : '—';
}
