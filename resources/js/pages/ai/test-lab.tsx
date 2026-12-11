import { Head } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowRight,
    CheckCircle2,
    FlaskConical,
    Package,
    Plus,
    RotateCcw,
    SendHorizontal,
    ShieldAlert,
    Sparkles,
    UserRound,
    Wrench,
    XCircle,
} from 'lucide-react';
import * as React from 'react';
import type {
    AiSettings,
    ProvidersPayload,
    TestSession,
    TestTurn,
} from '@/components/ai/types';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ChannelIcon } from '@/components/ui/channel-icon';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { IconButton } from '@/components/ui/icon-button';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { jsonFetch } from '@/components/workspace/lib/json-fetch';
import { t as translate, useT } from '@/i18n';
import { formatBDT, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { persona, testLab } from '@/routes/ai';
import {
    messages as messagesRoute,
    reset as resetRoute,
    store as storeRoute,
    update as updateRoute,
} from '@/routes/ai/test-lab/sessions';

type Props = {
    settings: AiSettings;
    providers: ProvidersPayload;
    channels: string[];
};

const DEFAULT_PROVIDER = '__default';

async function send<T>(
    url: string,
    method: 'POST' | 'PATCH',
    body: unknown,
): Promise<T> {
    if (method === 'POST') {
        return jsonFetch<T>(url, { method: 'POST', body });
    }

    return jsonFetch<T>(url, {
        method: 'POST',
        body: { ...(body as object), _method: 'PATCH' },
    });
}

/** Test Lab — Figma 06 AI Agent · Test Lab 33:66339 (dark 33:68308), price-mismatch blocked 37:40445, loading 37:11593. */
export default function TestLab({ settings, providers, channels }: Props) {
    const t = useT();
    const [session, setSession] = React.useState<TestSession | null>(null);
    const [selected, setSelected] = React.useState<string | null>(null);
    const [text, setText] = React.useState('');
    const [pending, setPending] = React.useState(false);
    const [error, setError] = React.useState<string | null>(null);
    const listRef = React.useRef<HTMLDivElement>(null);
    const name = settings.assistant_name || settings.business_name;

    const start = React.useCallback(
        async (
            channel = 'messenger',
            provider: string | null = null,
            customer_name: string | null = null,
        ) => {
            setError(null);
            try {
                const res = await send<{ data: TestSession }>(
                    storeRoute.url(),
                    'POST',
                    { channel, provider, customer_name },
                );
                setSession(res.data);
                setSelected(null);
            } catch {
                setError(translate('ai.errors.generic'));
            }
        },
        [],
    );

    React.useEffect(() => {
        void start();
    }, [start]);

    React.useEffect(() => {
        listRef.current?.scrollTo({
            top: listRef.current.scrollHeight,
            behavior: 'smooth',
        });
    }, [session?.turns.length, pending]);

    async function patch(
        data: Partial<
            Pick<TestSession, 'channel' | 'provider' | 'customer_name'>
        >,
    ) {
        if (!session) {
            return;
        }
        setSession({ ...session, ...data });
        try {
            const res = await send<{ data: TestSession }>(
                updateRoute.url(session.id),
                'PATCH',
                data,
            );
            setSession(res.data);
        } catch {
            await start(
                data.channel ?? session.channel,
                data.provider ?? session.provider,
                data.customer_name ?? session.customer_name,
            );
        }
    }

    async function submit(value: string) {
        const message = value.trim();
        if (!session || !message || pending) {
            return;
        }
        setPending(true);
        setError(null);
        setText('');
        const optimistic: TestTurn = {
            id: `tmp-${Date.now()}`,
            role: 'customer',
            text: message,
            created_at: new Date().toISOString(),
        };
        setSession({ ...session, turns: [...session.turns, optimistic] });
        try {
            const res = await send<{
                data: { session: TestSession; turns: TestTurn[] };
            }>(messagesRoute.url(session.id), 'POST', { text: message });
            setSession(res.data.session);
            const ai = res.data.turns.find((x) => x.role !== 'customer');
            if (ai) {
                setSelected(ai.id);
            }
        } catch (e) {
            setSession(session);
            setText(message);
            setError(
                e instanceof Error && e.message.includes('404')
                    ? translate('ai.test_lab.errors.session_expired')
                    : translate('ai.errors.generic'),
            );
        } finally {
            setPending(false);
        }
    }

    const turns = session?.turns ?? [];
    const selectedTurn =
        turns.find((x) => x.id === selected) ??
        [...turns].reverse().find((x) => x.role !== 'customer') ??
        null;

    return (
        <div className="flex flex-col gap-6">
            <Head title={t('ai.test_lab.title')} />
            <PageHeader
                title={t('ai.test_lab.title')}
                description={t('ai.test_lab.description')}
                actions={
                    <Button
                        variant="secondary"
                        onClick={() =>
                            session &&
                            void start(
                                session.channel,
                                session.provider,
                                session.customer_name,
                            )
                        }
                    >
                        <Plus /> {t('ai.test_lab.new_session')}
                    </Button>
                }
            />
            {error ? <Alert type="error" title={error} /> : null}

            <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)] xl:grid-cols-[260px_minmax(0,1fr)_340px]">
                {/* Simulation */}
                <div className="flex flex-col gap-6">
                    <Card className="flex flex-col gap-4 p-5">
                        <h2 className="text-h4 text-primary">
                            {t('ai.test_lab.simulation')}
                        </h2>
                        <div
                            className="flex flex-col gap-2"
                            role="radiogroup"
                            aria-label={t('ai.test_lab.channel')}
                        >
                            <span className="text-label text-secondary">
                                {t('ai.test_lab.channel')}
                            </span>
                            {channels.map((c) => (
                                <button
                                    key={c}
                                    type="button"
                                    role="radio"
                                    aria-checked={session?.channel === c}
                                    onClick={() => void patch({ channel: c })}
                                    className={cn(
                                        'flex h-11 items-center gap-3 rounded-lg border px-3 text-label-lg text-primary outline-none focus-visible:shadow-focus',
                                        session?.channel === c
                                            ? 'border-brand bg-brand-subtle'
                                            : 'border-default hover:bg-hover',
                                    )}
                                >
                                    <ChannelIcon
                                        channel={
                                            c === 'fb_comments' ? 'facebook' : c
                                        }
                                        className="size-5"
                                    />
                                    {t(`ai.channels.types.${c}`)}
                                    {session?.channel === c ? (
                                        <CheckCircle2
                                            className="ms-auto size-4 text-brand-text"
                                            aria-hidden
                                        />
                                    ) : null}
                                </button>
                            ))}
                        </div>
                        <Field
                            label={t('ai.test_lab.provider')}
                            hint={t('ai.test_lab.provider_hint')}
                        >
                            <Select
                                value={session?.provider ?? DEFAULT_PROVIDER}
                                onValueChange={(v) =>
                                    void patch({
                                        provider:
                                            v === DEFAULT_PROVIDER
                                                ? null
                                                : (v as TestSession['provider']),
                                    })
                                }
                            >
                                <SelectTrigger>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value={DEFAULT_PROVIDER}>
                                        {t('ai.test_lab.provider_default')}
                                    </SelectItem>
                                    {providers.providers.map((p) => (
                                        <SelectItem
                                            key={p.value}
                                            value={p.value}
                                            disabled={!p.configured}
                                        >
                                            {t(`ai.providers.${p.value}`)}
                                            {p.configured
                                                ? ''
                                                : ` · ${t('ai.model.not_configured')}`}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </Field>
                        <Field label={t('ai.test_lab.customer_name')}>
                            <Input
                                defaultValue={session?.customer_name ?? ''}
                                key={session?.id}
                                placeholder={t(
                                    'ai.test_lab.customer_placeholder',
                                )}
                                maxLength={80}
                                onBlur={(e) =>
                                    e.target.value !==
                                        (session?.customer_name ?? '') &&
                                    void patch({
                                        customer_name: e.target.value || null,
                                    })
                                }
                            />
                        </Field>
                    </Card>
                    <Card className="flex flex-col gap-3 p-5">
                        <h2 className="text-h4 text-primary">
                            {t('ai.test_lab.try')}
                        </h2>
                        {[1, 2, 3, 4, 5].map((i) => (
                            <button
                                key={i}
                                type="button"
                                onClick={() =>
                                    void submit(t(`ai.test_lab.examples.e${i}`))
                                }
                                className="flex items-center gap-2 rounded-md text-start text-body-sm text-primary outline-none hover:text-brand-text focus-visible:shadow-focus"
                            >
                                <ArrowRight
                                    className="size-4 shrink-0 text-tertiary"
                                    aria-hidden
                                />{' '}
                                {t(`ai.test_lab.examples.e${i}`)}
                            </button>
                        ))}
                    </Card>
                </div>

                {/* Chat */}
                <Card className="flex min-h-[560px] flex-col overflow-hidden lg:h-[calc(100dvh-14rem)]">
                    <div className="flex items-center gap-3 border-b border-default px-5 py-3">
                        <span className="flex size-9 items-center justify-center rounded-full bg-brand-subtle text-brand-text">
                            <UserRound className="size-4" aria-hidden />
                        </span>
                        <div className="min-w-0">
                            <p className="truncate text-label-lg text-primary">
                                {session?.customer_name ||
                                    t('ai.test_lab.customer_placeholder')}
                            </p>
                            <p className="truncate text-caption text-tertiary">
                                {session
                                    ? t(`ai.channels.types.${session.channel}`)
                                    : ''}{' '}
                                · {t('ai.test_lab.today')}
                            </p>
                        </div>
                        <IconButton
                            className="ms-auto"
                            label={t('ai.test_lab.new_session')}
                            icon={<RotateCcw />}
                            size="sm"
                            disabled={!session}
                            onClick={async () =>
                                session &&
                                setSession(
                                    (
                                        await send<{ data: TestSession }>(
                                            resetRoute.url(session.id),
                                            'POST',
                                            {},
                                        )
                                    ).data,
                                )
                            }
                        />
                    </div>
                    <div
                        ref={listRef}
                        className="flex flex-1 flex-col gap-4 overflow-y-auto bg-canvas p-5"
                        aria-live="polite"
                    >
                        {turns.length === 0 && !pending ? (
                            <EmptyState
                                icon={<FlaskConical />}
                                tone="ai"
                                size="sm"
                                title={t('ai.test_lab.empty.title')}
                                description={t('ai.test_lab.empty.desc')}
                                className="my-auto"
                            />
                        ) : null}
                        {turns.map((turn) => (
                            <TurnBubble
                                key={turn.id}
                                turn={turn}
                                name={name}
                                selected={selectedTurn?.id === turn.id}
                                onSelect={() => setSelected(turn.id)}
                            />
                        ))}
                        {pending ? (
                            <span className="flex items-center gap-2 self-end text-label-sm text-accent-text">
                                <Sparkles
                                    className="size-3.5 animate-pulse"
                                    aria-hidden
                                />{' '}
                                {t('ai.test_lab.typing', { name })}
                            </span>
                        ) : null}
                    </div>
                    <form
                        className="flex items-end gap-2 border-t border-default p-3"
                        onSubmit={(e) => {
                            e.preventDefault();
                            void submit(text);
                        }}
                    >
                        <Textarea
                            value={text}
                            onChange={(e) => setText(e.target.value)}
                            onKeyDown={(e) => {
                                if (
                                    e.key === 'Enter' &&
                                    !e.shiftKey &&
                                    !e.nativeEvent.isComposing
                                ) {
                                    e.preventDefault();
                                    void submit(text);
                                }
                            }}
                            placeholder={t('ai.test_lab.input_placeholder')}
                            aria-label={t('ai.test_lab.input_placeholder')}
                            rows={1}
                            autoResize
                            maxRows={5}
                            maxLength={2000}
                            className="flex-1"
                        />
                        <IconButton
                            type="submit"
                            variant="primary"
                            label={t('ai.test_lab.send')}
                            icon={<SendHorizontal />}
                            loading={pending}
                            disabled={!text.trim() || !session}
                        />
                    </form>
                </Card>

                {/* Inspector */}
                <div className="lg:col-span-2 xl:col-span-1">
                    <Inspector turn={selectedTurn} />
                </div>
            </div>
        </div>
    );
}

function TurnBubble({
    turn,
    name,
    selected,
    onSelect,
}: {
    turn: TestTurn;
    name: string;
    selected: boolean;
    onSelect: () => void;
}) {
    const t = useT();
    if (turn.role === 'customer') {
        return (
            <div className="max-w-[80%] self-start rounded-lg bg-surface px-3 py-2 text-body whitespace-pre-wrap text-primary shadow-xs">
                {turn.text}
            </div>
        );
    }
    if (turn.role === 'system') {
        return (
            <button
                type="button"
                onClick={onSelect}
                className="self-center rounded-full bg-subtle px-3 py-1 text-caption text-secondary"
            >
                {turn.text}
            </button>
        );
    }
    const blocked = turn.debug?.verifier && !turn.debug.verifier.passed;

    return (
        <button
            type="button"
            onClick={onSelect}
            aria-pressed={selected}
            className={cn(
                'flex max-w-[85%] flex-col gap-2 self-end rounded-lg border p-3 text-start outline-none focus-visible:shadow-focus',
                selected
                    ? 'border-accent bg-accent-subtle'
                    : 'border-transparent bg-accent-subtle/60 hover:border-accent',
            )}
        >
            <span className="flex items-center gap-1 self-end text-label-sm text-accent-text">
                <Sparkles className="size-3.5" aria-hidden />{' '}
                {t('ai.ai_label', { name })}
                {turn.debug?.provider ? (
                    <span className="text-tertiary">
                        {' '}
                        · {t(`ai.providers.${turn.debug.provider}`)}
                    </span>
                ) : null}
            </span>
            <span className="text-body whitespace-pre-wrap text-primary">
                {turn.text}
            </span>
            {turn.products && turn.products.length > 0 ? (
                <span className="flex flex-col gap-2">
                    {turn.products.map((p) => (
                        <span
                            key={`${p.product_id}:${p.variant_id}`}
                            className="flex items-center gap-3 rounded-md border border-default bg-surface p-2"
                        >
                            {p.image_url ? (
                                <img
                                    src={p.image_url}
                                    alt=""
                                    className="rounded size-10 object-cover"
                                />
                            ) : (
                                <span className="rounded flex size-10 items-center justify-center bg-subtle">
                                    <Package
                                        className="size-4 text-tertiary"
                                        aria-hidden
                                    />
                                </span>
                            )}
                            <span className="min-w-0">
                                <span className="block truncate text-label text-primary">
                                    {p.title}
                                </span>
                                <span className="block text-caption text-secondary">
                                    {formatBDT(p.price_minor)}
                                    {p.subtitle ? ` · ${p.subtitle}` : ''}
                                </span>
                            </span>
                        </span>
                    ))}
                </span>
            ) : null}
            {turn.quick_replies && turn.quick_replies.length > 0 ? (
                <span className="flex flex-wrap gap-1">
                    {turn.quick_replies.map((q) => (
                        <Badge key={q.title} tone="outline" size="sm">
                            {q.title}
                        </Badge>
                    ))}
                </span>
            ) : null}
            {turn.order_draft ? (
                <span className="rounded-md border border-default bg-surface p-2 text-caption text-secondary">
                    {t('ai.test_lab.order_draft')}:{' '}
                    {formatBDT(turn.order_draft.total_minor)}
                </span>
            ) : null}
            {turn.status === 'handoff' && turn.handoff ? (
                <Badge tone="warning" size="sm" icon={<UserRound />}>
                    {t('ai.test_lab.handoff', { reason: turn.handoff.reason })}
                </Badge>
            ) : null}
            {blocked ? (
                <Badge tone="danger" size="sm" icon={<ShieldAlert />}>
                    {t('ai.test_lab.inspector.verifier_failed')}
                </Badge>
            ) : null}
        </button>
    );
}

function Row({
    label,
    children,
}: {
    label: string;
    children: React.ReactNode;
}) {
    return (
        <div className="flex items-start justify-between gap-3 text-body-sm">
            <span className="text-secondary">{label}</span>
            <span className="min-w-0 text-end text-primary">{children}</span>
        </div>
    );
}

function Inspector({ turn }: { turn: TestTurn | null }) {
    const t = useT();
    const d = turn?.debug;
    if (!turn || !d) {
        return (
            <Card className="p-5">
                <h2 className="mb-2 text-h4 text-primary">
                    {t('ai.test_lab.inspector.title')}
                </h2>
                <p className="text-body-sm text-secondary">
                    {t('ai.test_lab.inspector.select')}
                </p>
            </Card>
        );
    }
    const confidence = d.confidence ?? null;
    const failovers = (d.failovers ?? []).map((f) =>
        typeof f === 'string' ? f : f.provider,
    );

    return (
        <div className="flex flex-col gap-4">
            <Card className="flex flex-col gap-3 p-5">
                <h2 className="text-h4 text-primary">
                    {t('ai.test_lab.inspector.title')}
                </h2>
                <div className="flex gap-4">
                    <div className="flex flex-col justify-center rounded-lg bg-success-subtle px-4 py-3">
                        <span className="text-caption text-success-text">
                            {t('ai.test_lab.inspector.confidence')}
                        </span>
                        <span className="text-h2 text-success-text tabular">
                            {confidence === null
                                ? '—'
                                : formatNumber(confidence, undefined, {
                                      maximumFractionDigits: 2,
                                      minimumFractionDigits: 2,
                                  })}
                        </span>
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                        <Row label={t('ai.test_lab.inspector.language')}>
                            {d.detected_language
                                ? `${t(`ai.preview.registers.${d.detected_language}`)} → ${t(`ai.preview.registers.${d.register ?? 'bn'}`)}`
                                : '—'}
                        </Row>
                        <Row label={t('ai.test_lab.inspector.intent')}>
                            {d.intent ?? '—'}
                        </Row>
                        <Row label={t('ai.test_lab.inspector.model')}>
                            {d.model ?? '—'}
                        </Row>
                    </div>
                </div>
                <Row label={t('ai.test_lab.inspector.latency')}>
                    {d.latency_ms === null
                        ? '—'
                        : `${formatNumber(d.latency_ms)} ms`}
                </Row>
                <Row label={t('ai.test_lab.inspector.tokens')}>
                    {formatNumber(d.input_tokens)} /{' '}
                    {formatNumber(d.output_tokens)}
                </Row>
                <Row label={t('ai.test_lab.inspector.cost')}>
                    ${(d.cost_usd_micros / 1_000_000).toFixed(5)}
                </Row>
                {failovers.length > 0 ? (
                    <Row label={t('ai.test_lab.inspector.failovers')}>
                        {failovers
                            .map((p) => t(`ai.providers.${p}`))
                            .join(' → ')}
                    </Row>
                ) : null}
                {d.regenerated ? (
                    <Badge tone="warning" size="sm">
                        {t('ai.test_lab.inspector.regenerated')}
                    </Badge>
                ) : null}
                {d.escalated_to_pro ? (
                    <Badge tone="ai" size="sm">
                        {t('ai.test_lab.inspector.escalated')}
                    </Badge>
                ) : null}
                {turn.handoff ? (
                    <Row label={t('ai.test_lab.inspector.handoff')}>
                        {turn.handoff.reason}
                    </Row>
                ) : null}
            </Card>

            <Card className="flex flex-col gap-3 p-5">
                <div className="flex items-center justify-between gap-2">
                    <h3 className="text-title text-primary">
                        {t('ai.test_lab.inspector.verifier')}
                    </h3>
                    {d.verifier ? (
                        <Badge
                            tone={d.verifier.passed ? 'success' : 'danger'}
                            dot
                            size="sm"
                        >
                            {d.verifier.passed
                                ? t('ai.test_lab.inspector.verifier_ok')
                                : t('ai.test_lab.inspector.verifier_failed')}
                        </Badge>
                    ) : null}
                </div>
                {d.verifier?.issues.map((issue) => (
                    <span
                        key={issue}
                        className="flex items-center gap-2 text-body-sm text-danger-text"
                    >
                        <XCircle className="size-4 shrink-0" aria-hidden />{' '}
                        <code className="break-all">{issue}</code>
                    </span>
                ))}
                {(d.verifier?.amounts_minor ?? []).map((a) => (
                    <span
                        key={a}
                        className="flex items-center gap-2 text-body-sm text-primary"
                    >
                        <CheckCircle2
                            className="size-4 shrink-0 text-success-text"
                            aria-hidden
                        />{' '}
                        {formatBDT(a)}
                    </span>
                ))}
                {d.blocked_draft ? (
                    <div className="rounded-md border border-danger bg-danger-subtle p-3">
                        <span className="flex items-center gap-1 text-label-sm text-danger-text">
                            <AlertTriangle className="size-3.5" aria-hidden />{' '}
                            {t('ai.test_lab.inspector.blocked_draft')}
                        </span>
                        <p className="mt-1 text-body-sm text-primary line-through decoration-danger">
                            {d.blocked_draft.reply}
                        </p>
                    </div>
                ) : null}
            </Card>

            <Card className="flex flex-col gap-3 p-5">
                <h3 className="text-title text-primary">
                    {t('ai.test_lab.inspector.sources')}
                </h3>
                {d.sources.length === 0 ? (
                    <p className="text-body-sm text-tertiary">
                        {t('ai.test_lab.inspector.no_sources')}
                    </p>
                ) : null}
                {d.sources.map((s) => (
                    <div
                        key={`${s.kind}:${s.id}`}
                        className="flex items-center justify-between gap-2 rounded-md border border-default px-3 py-2"
                    >
                        <span className="min-w-0 truncate text-body-sm text-primary">
                            {s.title ?? s.source_title ?? s.id}
                        </span>
                        <Badge size="sm" tone="ai">
                            {s.score !== undefined
                                ? s.score.toFixed(2)
                                : s.kind}
                        </Badge>
                    </div>
                ))}
            </Card>

            <Card className="flex flex-col gap-3 p-5">
                <h3 className="text-title text-primary">
                    {t('ai.test_lab.inspector.tools')}
                </h3>
                {d.tool_calls.length === 0 ? (
                    <p className="text-body-sm text-tertiary">
                        {t('ai.test_lab.inspector.no_tools')}
                    </p>
                ) : (
                    <div className="flex flex-col gap-1 rounded-md bg-subtle p-3 font-mono text-caption text-primary">
                        {d.tool_calls.map((c, i) => (
                            <span
                                key={i}
                                className="flex items-start gap-2 break-all"
                            >
                                <Wrench
                                    className={cn(
                                        'mt-0.5 size-3 shrink-0',
                                        c.ok
                                            ? 'text-success-text'
                                            : 'text-danger-text',
                                    )}
                                    aria-hidden
                                />
                                <span>
                                    {c.name}(
                                    {c.args ? JSON.stringify(c.args) : ''})
                                    {c.summary ? ` → ${c.summary}` : ''}
                                    {c.latency_ms !== undefined ? (
                                        <span className="text-tertiary">
                                            {' '}
                                            {c.latency_ms}ms
                                        </span>
                                    ) : null}
                                </span>
                            </span>
                        ))}
                    </div>
                )}
            </Card>
        </div>
    );
}

TestLab.layout = () => ({
    breadcrumbs: [
        { label: translate('ai.title'), href: persona.url() },
        { label: translate('ai.test_lab.title'), href: testLab.url() },
    ],
});
