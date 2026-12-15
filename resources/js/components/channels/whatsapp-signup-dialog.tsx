import { router } from '@inertiajs/react';
import { CircleCheck, MessageCircle } from 'lucide-react';
import * as React from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ChannelLogo } from '@/components/ui/channel-icon';
import {
    Dialog,
    DialogBody,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { jsonFetch } from '@/components/workspace/lib/json-fetch';
import { getLocale, useT } from '@/i18n';
import { formatDateTime } from '@/lib/format';
import channelRoutes from '@/routes/channels';
import { loadFacebookSdk, parseEmbeddedSignupMessage } from './fb-sdk';
import type { EmbeddedSignupSession } from './fb-sdk';
import type { MetaConfig } from './types';
import {
    WhatsappSlotSkeleton,
    WhatsappWaitlisted,
} from './whatsapp-waitlisted';
import type { WhatsappSlotStatus } from './whatsapp-waitlisted';

type Phase = 'intro' | 'waiting' | 'finishing';

/**
 * WhatsApp Embedded Signup with Coexistence (Figma 41:61218 know-before → 41:61351 Meta popup → success).
 * FB.login (from the click) returns a `code`; the popup posts WA_EMBEDDED_SIGNUP with the WABA + phone ids.
 * Both go to `channels.whatsapp.signup`. Needs real Meta credentials (unverified in dev).
 *
 * Onboarding slots: before the popup, the dialog checks Meta's weekly Embedded Signup slots
 * (`channels.whatsapp.slot`). With no free slot and no reservation it shows the Waitlisted state
 * (Figma 34:140327) instead. Reconnecting an existing number (`reconnect`) skips the check.
 */
export function WhatsappSignupDialog({
    open,
    onOpenChange,
    meta,
    reconnect = false,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    meta: MetaConfig;
    reconnect?: boolean;
}) {
    const t = useT();
    const slot = useSlotStatus(open && !reconnect && meta.whatsapp);
    const [mode, setMode] = React.useState<'coexistence' | 'cloud'>(
        'coexistence',
    );
    const [phase, setPhase] = React.useState<Phase>('intro');
    const [error, setError] = React.useState<string | null>(null);
    const session = React.useRef<EmbeddedSignupSession | null>(null);
    const code = React.useRef<string | null>(null);

    const finish = React.useCallback(() => {
        if (!session.current || !code.current) return;
        setPhase('finishing');
        router.post(
            channelRoutes.whatsapp.signup().url,
            {
                code: code.current,
                waba_id: session.current.wabaId,
                phone_number_id: session.current.phoneNumberId,
                business_id: session.current.businessId ?? null,
                coexistence: session.current.coexistence,
            },
            {
                onSuccess: () => onOpenChange(false),
                onFinish: () => setPhase('intro'),
            },
        );
    }, [onOpenChange]);

    React.useEffect(() => {
        if (!open) return;
        const onMessage = (e: MessageEvent) => {
            const m = parseEmbeddedSignupMessage(e);
            if (!m) return;
            if (m.kind === 'cancel') {
                setPhase('intro');
                setError(t('channels.connect.whatsapp.cancelled'));
                return;
            }
            session.current = m.session;
            finish();
        };
        window.addEventListener('message', onMessage);
        return () => window.removeEventListener('message', onMessage);
    }, [open, finish, t]);

    const start = async () => {
        setError(null);
        if (!meta.app_id || !meta.wa_es_config_id) return;
        try {
            const FB = await loadFacebookSdk(
                meta.app_id,
                meta.graph_version,
                getLocale() === 'en' ? 'en' : 'bn',
            );
            setPhase('waiting');
            FB.login(
                (res) => {
                    if (!res.authResponse?.code) {
                        setPhase('intro');
                        setError(t('channels.connect.whatsapp.cancelled'));
                        return;
                    }
                    code.current = res.authResponse.code;
                    finish();
                },
                {
                    config_id: meta.wa_es_config_id,
                    response_type: 'code',
                    override_default_response_type: true,
                    extras: {
                        setup: {},
                        sessionInfoVersion: '3',
                        ...(mode === 'coexistence'
                            ? {
                                  featureType:
                                      'whatsapp_business_app_onboarding',
                              }
                            : {}),
                    },
                },
            );
        } catch {
            setPhase('intro');
            setError(t('channels.connect.whatsapp.sdk_failed'));
        }
    };

    const points = ['coexistence', 'history', 'business', 'templates'] as const;

    if (slot.status === 'loading' || (slot.data && !slot.data.can_start)) {
        return (
            <Dialog open={open} onOpenChange={onOpenChange}>
                <DialogContent size="lg" closeLabel={t('core.common.close')}>
                    {slot.data && !slot.data.can_start ? (
                        <WhatsappWaitlisted
                            status={slot.data}
                            busy={slot.busy}
                            onJoin={() => slot.mutate('join')}
                            onLeave={() => slot.mutate('leave')}
                        />
                    ) : (
                        <WhatsappSlotSkeleton />
                    )}
                </DialogContent>
            </Dialog>
        );
    }

    const reservedUntil = slot.data?.entry?.reserved_until ?? null;

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent size="md" closeLabel={t('core.common.close')}>
                <DialogHeader>
                    <div className="mb-2">
                        <ChannelLogo channel="whatsapp" size={40} />
                    </div>
                    <DialogTitle>
                        {t('channels.connect.whatsapp.title')}
                    </DialogTitle>
                    <DialogDescription>
                        {t('channels.connect.whatsapp.know_before')}
                    </DialogDescription>
                </DialogHeader>
                <DialogBody className="flex flex-col gap-4">
                    {reservedUntil ? (
                        <Alert
                            type="success"
                            description={t(
                                'whatsapp_slots.waitlisted.reserved',
                                {
                                    time: formatDateTime(reservedUntil),
                                },
                            )}
                        />
                    ) : null}
                    {slot.status === 'error' ? (
                        <Alert
                            type="warning"
                            description={t('whatsapp_slots.waitlisted.error')}
                        />
                    ) : null}
                    {!meta.whatsapp ? (
                        <Alert
                            type="warning"
                            description={t(
                                'channels.errors.whatsapp_not_configured',
                            )}
                        />
                    ) : null}
                    <ul className="flex flex-col gap-2">
                        {points.map((p) => (
                            <li
                                key={p}
                                className="flex gap-2 text-body-sm text-secondary"
                            >
                                <CircleCheck
                                    aria-hidden
                                    className="mt-0.5 size-4 shrink-0 text-success"
                                />
                                {t(`channels.connect.whatsapp.points.${p}`)}
                            </li>
                        ))}
                    </ul>
                    <fieldset className="flex flex-col gap-2">
                        <legend className="mb-1 text-label text-primary">
                            {t('channels.connect.whatsapp.mode')}
                        </legend>
                        <RadioGroup
                            value={mode}
                            onValueChange={(v) =>
                                setMode(v as 'coexistence' | 'cloud')
                            }
                        >
                            <RadioGroupItem
                                value="coexistence"
                                label={t(
                                    'channels.connect.whatsapp.mode_coexistence',
                                )}
                            />
                            <RadioGroupItem
                                value="cloud"
                                label={t(
                                    'channels.connect.whatsapp.mode_cloud',
                                )}
                            />
                        </RadioGroup>
                    </fieldset>
                    {phase !== 'intro' ? (
                        <Alert
                            type="info"
                            description={t(
                                phase === 'waiting'
                                    ? 'channels.connect.whatsapp.waiting'
                                    : 'channels.connect.whatsapp.finishing',
                            )}
                        />
                    ) : null}
                    {error ? <Alert type="error" description={error} /> : null}
                </DialogBody>
                <DialogFooter>
                    <Button
                        variant="secondary"
                        onClick={() => onOpenChange(false)}
                    >
                        {t('core.common.cancel')}
                    </Button>
                    <Button
                        onClick={start}
                        disabled={!meta.whatsapp || phase !== 'intro'}
                        loading={phase !== 'intro'}
                    >
                        <MessageCircle aria-hidden />
                        {t('channels.connect.whatsapp.start')}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

type SlotState = {
    status: 'idle' | 'loading' | 'ready' | 'error';
    data: WhatsappSlotStatus | null;
    busy: boolean;
    mutate: (action: 'join' | 'leave') => void;
};

/** Loads the workspace's WhatsApp slot status each time the dialog opens; join / leave the waitlist. */
function useSlotStatus(enabled: boolean): SlotState {
    const [status, setStatus] = React.useState<SlotState['status']>('idle');
    const [data, setData] = React.useState<WhatsappSlotStatus | null>(null);
    const [busy, setBusy] = React.useState(false);

    React.useEffect(() => {
        if (!enabled) {
            setStatus('idle');
            setData(null);

            return;
        }

        let cancelled = false;
        setStatus('loading');
        jsonFetch<{ data: WhatsappSlotStatus }>(
            channelRoutes.whatsapp.slot().url,
        )
            .then((r) => {
                if (!cancelled) {
                    setData(r.data);
                    setStatus('ready');
                }
            })
            .catch(() => {
                // Fail open: the server still refuses a signup without a slot (409 WHATSAPP_WAITLISTED).
                if (!cancelled) {
                    setStatus('error');
                }
            });

        return () => {
            cancelled = true;
        };
    }, [enabled]);

    const mutate = React.useCallback((action: 'join' | 'leave') => {
        setBusy(true);
        const url =
            action === 'join'
                ? channelRoutes.whatsapp.waitlist.join().url
                : channelRoutes.whatsapp.waitlist.leave().url;
        jsonFetch<{ data: WhatsappSlotStatus }>(url, {
            method: 'POST',
            body: {},
        })
            .then((r) => setData(r.data))
            .catch(() => setStatus('error'))
            .finally(() => setBusy(false));
    }, []);

    return { status, data, busy, mutate };
}
