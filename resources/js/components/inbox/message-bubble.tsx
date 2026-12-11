import {
    AlertCircle,
    Bot,
    Check,
    CheckCheck,
    Clock,
    FileText,
    MapPin,
    MousePointerClick,
    Package,
    Pause,
    Play,
    RotateCw,
    Sparkles,
} from 'lucide-react';
import * as React from 'react';
import { Badge } from '@/components/ui';
import { useT } from '@/i18n';
import { formatBDT, formatTime, localizeDigits } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { Attachment, Message, Note } from './types';
import { clock, handoffReasonLabel } from './utils';

function DeliveryTick({ status }: { status: Message['delivery_status'] }) {
    const t = useT();
    const label = t(`inbox.delivery.${status}`);

    if (status === 'failed') {
        return (
            <AlertCircle className="size-3.5 text-danger" aria-label={label} />
        );
    }

    if (status === 'pending' || status === 'queued') {
        return <Clock className="size-3.5 text-tertiary" aria-label={label} />;
    }

    if (status === 'sent') {
        return <Check className="size-3.5 text-tertiary" aria-label={label} />;
    }

    return (
        <CheckCheck
            className={cn(
                'size-3.5',
                status === 'read' ? 'text-brand' : 'text-tertiary',
            )}
            aria-label={label}
        />
    );
}

function VoiceNote({ a, outbound }: { a: Attachment; outbound: boolean }) {
    const t = useT();
    const ref = React.useRef<HTMLAudioElement>(null);
    const [playing, setPlaying] = React.useState(false);
    const bars = React.useMemo(
        () => Array.from({ length: 28 }, (_, i) => 30 + ((i * 37) % 70)),
        [],
    );

    return (
        <div className="flex flex-col gap-2">
            <div className="flex items-center gap-3">
                <button
                    type="button"
                    aria-label={t('inbox.thread.voice')}
                    disabled={!a.url}
                    onClick={() => {
                        const el = ref.current;

                        if (!el) {
                            return;
                        }

                        if (el.paused) {
                            void el.play();
                        } else {
                            el.pause();
                        }
                    }}
                    className={cn(
                        'flex size-8 shrink-0 items-center justify-center rounded-full',
                        outbound
                            ? 'bg-surface text-brand'
                            : 'bg-brand text-on-brand',
                    )}
                >
                    {playing ? (
                        <Pause className="size-4" />
                    ) : (
                        <Play className="size-4" />
                    )}
                </button>
                <div
                    className="flex h-6 flex-1 items-center gap-0.5"
                    aria-hidden
                >
                    {bars.map((h, i) => (
                        <span
                            key={i}
                            className={cn(
                                'w-[3px] rounded-full',
                                outbound ? 'bg-current/60' : 'bg-fg-tertiary',
                            )}
                            style={{ height: `${h}%` }}
                        />
                    ))}
                </div>
                <span className="text-caption tabular">
                    {localizeDigits(clock(a.duration_sec))}
                </span>
                {a.url ? (
                    <audio
                        ref={ref}
                        src={a.url}
                        preload="none"
                        onPlay={() => setPlaying(true)}
                        onPause={() => setPlaying(false)}
                        onEnded={() => setPlaying(false)}
                    />
                ) : null}
            </div>
            {a.transcript ? (
                <div
                    className={cn(
                        'rounded-md px-2.5 py-2 text-body-sm',
                        outbound ? 'bg-current/15' : 'bg-surface',
                    )}
                >
                    <div
                        className={cn(
                            'mb-0.5 flex items-center gap-1 text-label-sm',
                            outbound ? 'opacity-80' : 'text-accent-text',
                        )}
                    >
                        <Sparkles className="size-3" />{' '}
                        {t('inbox.thread.transcript')}
                    </div>
                    {a.transcript}
                </div>
            ) : null}
        </div>
    );
}

function Attachments({
    items,
    outbound,
}: {
    items: Attachment[];
    outbound: boolean;
}) {
    const t = useT();

    return (
        <div className="flex flex-col gap-2">
            {items.map((a, i) => {
                if (a.kind === 'audio') {
                    return <VoiceNote key={i} a={a} outbound={outbound} />;
                }

                if ((a.kind === 'image' || a.kind === 'sticker') && a.url) {
                    return (
                        <a
                            key={i}
                            href={a.url}
                            target="_blank"
                            rel="noreferrer"
                            className="block overflow-hidden rounded-md"
                        >
                            <img
                                src={a.url}
                                alt={a.file_name ?? t('inbox.thread.image')}
                                className="max-h-64 w-full object-cover"
                                loading="lazy"
                            />
                        </a>
                    );
                }

                if (a.kind === 'video' && a.url) {
                    return (
                        <video
                            key={i}
                            src={a.url}
                            controls
                            className="max-h-64 w-full rounded-md"
                            preload="metadata"
                        />
                    );
                }

                return (
                    <a
                        key={i}
                        href={a.url ?? undefined}
                        target="_blank"
                        rel="noreferrer"
                        className={cn(
                            'flex items-center gap-2 rounded-md px-2.5 py-2 text-body-sm',
                            outbound ? 'bg-current/15' : 'bg-surface',
                        )}
                    >
                        <FileText className="size-4 shrink-0" />
                        <span className="truncate">
                            {a.file_name ??
                                t(
                                    a.kind === 'image'
                                        ? 'inbox.thread.image'
                                        : 'inbox.thread.file',
                                )}
                        </span>
                    </a>
                );
            })}
        </div>
    );
}

/** Centered system line: takeover, assignment, status, handoff, ad referral. */
export function SystemLine({ m }: { m: Message }) {
    const t = useT();
    const c = m.content.type === 'event' ? m.content : null;
    const p = (c?.params ?? {}) as Record<string, string>;
    let text: string;

    switch (c?.event) {
        case 'takeover':
        case 'giveback':
        case 'ai_paused_echo':
        case 'ad_referral':
            text = t(`inbox.events.${c.event}`, p);
            break;
        case 'assigned':
        case 'unassigned':
            text = t(`inbox.events.${c.event}`, {
                by: p.by ?? '',
                name: p.name ?? '',
            });
            break;
        case 'status_changed':
            text = t(`inbox.events.status_${p.status ?? 'open'}`, {
                by: p.by ?? '',
            });
            break;
        case 'handoff':
            text = p.reason
                ? t('inbox.events.handoff', {
                      reason: [handoffReasonLabel(t, p.reason), p.detail]
                          .filter(Boolean)
                          .join(' · '),
                  })
                : t('inbox.events.handoff_plain');
            break;
        default:
            text =
                m.text ?? t('inbox.events.generic', { event: c?.event ?? '' });
    }

    return (
        <div className="flex justify-center py-1">
            <span className="inline-flex max-w-[85%] items-center gap-1.5 rounded-xl bg-subtle px-3 py-1 text-center text-caption text-secondary">
                {c?.event === 'handoff' ? (
                    <Bot className="size-3.5 text-accent" />
                ) : null}
                {text}
                <span className="text-tertiary">· {formatTime(m.sent_at)}</span>
            </span>
        </div>
    );
}

export function NoteBubble({ note }: { note: Note }) {
    const t = useT();

    return (
        <div className="flex justify-end">
            <div className="max-w-[72%] rounded-lg border border-dashed border-warning bg-warning-subtle px-3.5 py-2.5">
                <div className="mb-1 text-label-sm text-warning-text">
                    {t('inbox.thread.internal_note')} · {note.author?.name}
                </div>
                <p className="text-body whitespace-pre-wrap text-primary">
                    {note.body}
                </p>
                <div className="mt-1 text-end text-caption text-tertiary">
                    {formatTime(note.created_at)}
                </div>
            </div>
        </div>
    );
}

/** One chat bubble (inbound grey / outbound brand), with AI label and delivery ticks. */
export function MessageBubble({
    m,
    onRetry,
    canRetry,
}: {
    m: Message;
    onRetry?: (m: Message) => void;
    canRetry?: boolean;
}) {
    const t = useT();

    if (m.sender_type === 'system') {
        return <SystemLine m={m} />;
    }

    const outbound = m.direction === 'outbound';
    const ai = m.sender_type === 'ai';
    const c = m.content;
    const bubble = cn(
        'rounded-xl px-3.5 py-2.5 text-body',
        outbound
            ? 'rounded-ee-sm bg-brand text-on-brand'
            : 'rounded-es-sm bg-subtle text-primary',
        m.delivery_status === 'failed' && 'opacity-80',
    );
    let body: React.ReactNode;

    switch (c.type) {
        case 'media':
            body = (
                <div className={cn(bubble, 'flex min-w-56 flex-col gap-2')}>
                    <Attachments items={c.attachments} outbound={outbound} />
                    {c.text ? (
                        <p className="whitespace-pre-wrap">{c.text}</p>
                    ) : null}
                </div>
            );
            break;
        case 'products':
            body = (
                <div className="flex flex-col gap-2">
                    {c.text ? <div className={bubble}>{c.text}</div> : null}
                    <div className="flex gap-2 overflow-x-auto">
                        {c.products.map((p) => (
                            <div
                                key={`${p.product_id}-${p.variant_id}`}
                                className="w-44 shrink-0 overflow-hidden rounded-lg border border-default bg-surface text-primary"
                            >
                                {p.image_url ? (
                                    <img
                                        src={p.image_url}
                                        alt=""
                                        className="h-28 w-full object-cover"
                                    />
                                ) : (
                                    <div className="flex h-28 items-center justify-center bg-subtle">
                                        <Package className="size-6 text-tertiary" />
                                    </div>
                                )}
                                <div className="flex flex-col gap-0.5 p-2.5">
                                    <span className="truncate text-label">
                                        {p.title}
                                    </span>
                                    {p.subtitle ? (
                                        <span className="truncate text-caption text-secondary">
                                            {p.subtitle}
                                        </span>
                                    ) : null}
                                    <div className="mt-1 flex items-center justify-between">
                                        <span className="text-label tabular">
                                            {formatBDT(p.price_minor)}
                                        </span>
                                        <Badge
                                            tone={
                                                p.in_stock
                                                    ? 'success'
                                                    : 'neutral'
                                            }
                                            size="sm"
                                        >
                                            {t(
                                                p.in_stock
                                                    ? 'inbox.thread.in_stock'
                                                    : 'inbox.thread.out_of_stock',
                                            )}
                                        </Badge>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            );
            break;
        case 'order_confirmation':
            body = (
                <div className="w-64 overflow-hidden rounded-lg border border-default bg-surface text-primary">
                    <div className="flex items-center justify-between border-b border-subtle px-3 py-2">
                        <span className="flex items-center gap-1.5 text-label">
                            <Package className="size-4 text-brand" />
                            {t('inbox.thread.order_card', {
                                number: localizeDigits(String(c.order_number)),
                            })}
                        </span>
                        <Badge
                            tone={c.confirmed ? 'success' : 'warning'}
                            size="sm"
                        >
                            {t(
                                c.confirmed
                                    ? 'inbox.thread.order_confirmed'
                                    : 'inbox.thread.order_awaiting',
                            )}
                        </Badge>
                    </div>
                    <p className="px-3 py-2 text-body-sm whitespace-pre-wrap text-secondary">
                        {c.text}
                    </p>
                    <div className="flex items-center justify-between bg-subtle px-3 py-2 text-label">
                        <span className="text-secondary">
                            {t('inbox.thread.order_total')}
                        </span>
                        <span className="tabular">
                            {formatBDT(c.total_minor)}
                        </span>
                    </div>
                </div>
            );
            break;
        case 'template':
            body = (
                <div className={bubble}>
                    <div className="mb-1 text-label-sm opacity-80">
                        {t('inbox.thread.template', { name: c.name })}
                    </div>
                    <p className="whitespace-pre-wrap">{c.text ?? c.name}</p>
                </div>
            );
            break;
        case 'postback':
            body = (
                <div className={cn(bubble, 'flex items-center gap-1.5')}>
                    <MousePointerClick className="size-4" />
                    {t('inbox.thread.tapped', { title: c.title })}
                </div>
            );
            break;
        case 'location':
            body = (
                <a
                    className={cn(
                        bubble,
                        'flex items-center gap-1.5 underline-offset-2 hover:underline',
                    )}
                    href={`https://maps.google.com/?q=${c.latitude},${c.longitude}`}
                    target="_blank"
                    rel="noreferrer"
                >
                    <MapPin className="size-4" />
                    {c.label ?? t('inbox.thread.location')}
                </a>
            );
            break;
        case 'unsupported':
            body = (
                <div className={cn(bubble, 'italic opacity-80')}>
                    {c.text ??
                        t('inbox.thread.unsupported', {
                            type: c.provider_type ?? c.providerType ?? '?',
                        })}
                </div>
            );
            break;
        case 'event':
            return <SystemLine m={m} />;
        default:
            body = (
                <div className={cn(bubble, 'break-words whitespace-pre-wrap')}>
                    {m.text ?? ('text' in c ? c.text : '')}
                </div>
            );
    }

    return (
        <div
            className={cn(
                'group flex flex-col gap-1',
                outbound ? 'items-end' : 'items-start',
            )}
        >
            <div className="max-w-[72%]">{body}</div>
            <div
                className={cn(
                    'flex items-center gap-1.5 px-1 text-caption text-tertiary',
                    outbound && 'flex-row-reverse',
                )}
            >
                {outbound ? <DeliveryTick status={m.delivery_status} /> : null}
                <span className="tabular">{formatTime(m.sent_at)}</span>
                {ai ? (
                    <span className="inline-flex items-center gap-0.5 text-accent-text">
                        <Sparkles className="size-3" />{' '}
                        {t('inbox.thread.ai_label')}
                    </span>
                ) : m.sender_type === 'agent' && m.sender ? (
                    <span>{m.sender.name}</span>
                ) : null}
                {m.delivery_status === 'failed' ? (
                    <span className="inline-flex items-center gap-1 text-danger-text">
                        {m.error?.message ?? t('inbox.thread.failed')}
                        {canRetry && onRetry ? (
                            <button
                                type="button"
                                className="inline-flex items-center gap-0.5 text-link hover:underline"
                                onClick={() => onRetry(m)}
                            >
                                <RotateCw className="size-3" />{' '}
                                {t('inbox.thread.retry')}
                            </button>
                        ) : null}
                    </span>
                ) : null}
            </div>
        </div>
    );
}
