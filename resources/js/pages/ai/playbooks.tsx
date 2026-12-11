import { Head, router, useForm } from '@inertiajs/react';
import {
    CheckCircle2,
    History,
    Hand,
    MessageCircle,
    MessagesSquare,
    Pencil,
    Plus,
    Trash2,
    XCircle,
    Zap,
} from 'lucide-react';
import * as React from 'react';
import type {
    CommentConfig,
    Playbook,
    PlaybookKey,
    PlaybookRun,
    WelcomeConfig,
} from '@/components/ai/types';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import type { BadgeTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { IconButton } from '@/components/ui/icon-button';
import { Input } from '@/components/ui/input';
import { KpiCard } from '@/components/ui/kpi-card';
import { PageHeader } from '@/components/ui/page-header';
import { SegmentedControl } from '@/components/ui/segmented-control';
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
import {
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { TagInput } from '@/components/ui/tag-input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { t as translate, useT } from '@/i18n';
import { formatNumber, formatPercent, formatRelative } from '@/lib/format';
import { playbooks as playbooksRoute } from '@/routes/ai';
import { update } from '@/routes/ai/playbooks';

type Props = {
    playbooks: Playbook[];
    runs: PlaybookRun[];
    filters: { key: string | null };
    canManage: boolean;
};

const RUN_TONE: Record<PlaybookRun['status'], BadgeTone> = {
    pending: 'info',
    done: 'success',
    skipped: 'neutral',
    failed: 'danger',
};
const ICONS: Record<PlaybookKey, React.ReactNode> = {
    welcome: <MessageCircle />,
    comment_reply_dm: <MessagesSquare />,
};

/** Automations (L1 playbooks) — Figma 08 Automations: List 33:714, Empty 33:9250, comment rule editor 36:72264. */
export default function Playbooks({ playbooks, runs, canManage }: Props) {
    const t = useT();
    const [tab, setTab] = React.useState<'all' | 'runs'>('all');
    const [editing, setEditing] = React.useState<Playbook | null>(null);
    const active = playbooks.filter((p) => p.enabled).length;
    const runs7 = playbooks.reduce((n, p) => n + p.stats.runs_7d, 0);
    const done7 = playbooks.reduce((n, p) => n + p.stats.done_7d, 0);
    const failed7 = playbooks.reduce((n, p) => n + p.stats.failed_7d, 0);

    return (
        <div className="flex flex-col gap-6">
            <Head title={t('ai.playbooks.title')} />
            <PageHeader
                title={t('ai.playbooks.title')}
                description={t('ai.playbooks.description')}
            >
                <Tabs
                    value={tab}
                    onValueChange={(v) => setTab(v as 'all' | 'runs')}
                >
                    <TabsList>
                        <TabsTrigger
                            value="all"
                            count={formatNumber(playbooks.length)}
                        >
                            {t('ai.playbooks.tabs.all')}
                        </TabsTrigger>
                        <TabsTrigger
                            value="runs"
                            count={formatNumber(runs.length)}
                        >
                            {t('ai.playbooks.tabs.runs')}
                        </TabsTrigger>
                    </TabsList>
                </Tabs>
            </PageHeader>
            {!canManage ? (
                <Alert type="info" title={t('ai.read_only')} />
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <KpiCard
                    label={t('ai.playbooks.kpi.active')}
                    value={formatNumber(active)}
                    icon={<Zap />}
                    comparison={`/ ${formatNumber(playbooks.length)}`}
                />
                <KpiCard
                    label={t('ai.playbooks.kpi.runs')}
                    value={formatNumber(runs7)}
                    icon={<History />}
                />
                <KpiCard
                    label={t('ai.playbooks.kpi.success')}
                    value={
                        runs7 > 0
                            ? formatPercent(done7 / runs7, undefined, {
                                  ratio: true,
                              })
                            : '—'
                    }
                    icon={<CheckCircle2 />}
                    iconTone="success"
                />
                <KpiCard
                    label={t('ai.playbooks.kpi.failed')}
                    value={formatNumber(failed7)}
                    icon={<XCircle />}
                    iconTone="danger"
                />
            </div>

            {tab === 'all' ? (
                <TableContainer>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>
                                    {t('ai.playbooks.automation')}
                                </TableHead>
                                <TableHead>
                                    {t('ai.playbooks.status')}
                                </TableHead>
                                <TableHead className="hidden md:table-cell">
                                    {t('ai.playbooks.trigger')}
                                </TableHead>
                                <TableHead
                                    align="end"
                                    className="hidden sm:table-cell"
                                >
                                    {t('ai.playbooks.runs_7d')}
                                </TableHead>
                                <TableHead className="hidden lg:table-cell">
                                    {t('ai.playbooks.last_run')}
                                </TableHead>
                                <TableHead align="end">
                                    <span className="sr-only">
                                        {t('ai.playbooks.edit')}
                                    </span>
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {playbooks.map((p) => (
                                <TableRow key={p.id}>
                                    <TableCell>
                                        <div className="flex items-center gap-3">
                                            <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-brand-subtle text-brand-text [&_svg]:size-4">
                                                {ICONS[p.key]}
                                            </span>
                                            <div className="min-w-0">
                                                <p className="truncate text-label-lg text-primary">
                                                    {t(
                                                        `ai.playbooks.keys.${p.key}.title`,
                                                    )}
                                                </p>
                                                <p className="truncate text-caption text-tertiary">
                                                    {t(
                                                        `ai.playbooks.keys.${p.key}.desc`,
                                                    )}
                                                </p>
                                            </div>
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        <Badge
                                            tone={
                                                p.enabled
                                                    ? 'success'
                                                    : 'neutral'
                                            }
                                            dot
                                            size="sm"
                                        >
                                            {p.enabled
                                                ? t('ai.playbooks.on')
                                                : t('ai.playbooks.off')}
                                        </Badge>
                                    </TableCell>
                                    <TableCell className="hidden text-secondary md:table-cell">
                                        {t(
                                            `ai.playbooks.keys.${p.key}.trigger`,
                                        )}
                                    </TableCell>
                                    <TableCell
                                        align="end"
                                        className="hidden sm:table-cell"
                                    >
                                        {formatNumber(p.stats.runs_7d)}
                                    </TableCell>
                                    <TableCell className="hidden text-secondary lg:table-cell">
                                        {p.stats.last_run_at
                                            ? formatRelative(
                                                  p.stats.last_run_at,
                                              )
                                            : t('ai.playbooks.never')}
                                    </TableCell>
                                    <TableCell align="end">
                                        <div className="flex items-center justify-end gap-2">
                                            <Switch
                                                checked={p.enabled}
                                                disabled={!canManage}
                                                aria-label={t(
                                                    `ai.playbooks.keys.${p.key}.title`,
                                                )}
                                                onCheckedChange={(v) =>
                                                    router.patch(
                                                        update.url(p.id),
                                                        { enabled: v },
                                                        {
                                                            preserveScroll: true,
                                                        },
                                                    )
                                                }
                                            />
                                            {canManage ? (
                                                <IconButton
                                                    label={t(
                                                        'ai.playbooks.edit',
                                                    )}
                                                    icon={<Pencil />}
                                                    size="sm"
                                                    onClick={() =>
                                                        setEditing(p)
                                                    }
                                                />
                                            ) : null}
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                    <p className="border-t border-default px-4 py-3 text-caption text-tertiary">
                        {t('ai.playbooks.off_by_default')}
                    </p>
                </TableContainer>
            ) : runs.length === 0 ? (
                <EmptyState
                    icon={<History />}
                    title={t('ai.playbooks.runs.empty')}
                />
            ) : (
                <TableContainer>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>
                                    {t('ai.playbooks.runs.when')}
                                </TableHead>
                                <TableHead>
                                    {t('ai.playbooks.runs.playbook')}
                                </TableHead>
                                <TableHead className="hidden md:table-cell">
                                    {t('ai.playbooks.runs.customer')}
                                </TableHead>
                                <TableHead>
                                    {t('ai.playbooks.runs.result')}
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {runs.map((r) => (
                                <TableRow key={r.id}>
                                    <TableCell className="whitespace-nowrap text-secondary">
                                        {r.created_at
                                            ? formatRelative(r.created_at)
                                            : '—'}
                                    </TableCell>
                                    <TableCell className="text-label-lg">
                                        {t(
                                            `ai.playbooks.keys.${r.playbook_key}.title`,
                                        )}
                                    </TableCell>
                                    <TableCell className="hidden md:table-cell">
                                        <p className="text-body text-primary">
                                            {r.contact_name ?? '—'}
                                        </p>
                                        {r.comment_text ? (
                                            <p className="line-clamp-1 text-caption text-tertiary">
                                                {r.comment_text}
                                            </p>
                                        ) : null}
                                    </TableCell>
                                    <TableCell>
                                        <Badge
                                            tone={RUN_TONE[r.status]}
                                            dot
                                            size="sm"
                                        >
                                            {t(
                                                `ai.playbooks.runs.status.${r.status}`,
                                            )}
                                        </Badge>
                                        {r.error ? (
                                            <p className="mt-1 text-caption text-danger-text">
                                                {r.error}
                                            </p>
                                        ) : null}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </TableContainer>
            )}

            <PlaybookEditor
                playbook={editing}
                onClose={() => setEditing(null)}
            />
        </div>
    );
}

function PlaybookEditor({
    playbook,
    onClose,
}: {
    playbook: Playbook | null;
    onClose: () => void;
}) {
    const t = useT();
    const form = useForm<{
        enabled: boolean;
        config: WelcomeConfig | CommentConfig;
    }>({ enabled: false, config: {} as WelcomeConfig });

    React.useEffect(() => {
        if (playbook) {
            form.setData({
                enabled: playbook.enabled,
                config: structuredClone(playbook.config),
            });
            form.clearErrors();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [playbook]);

    const errors = form.errors as Record<string, string | undefined>;
    const setConfig = (patch: Partial<WelcomeConfig & CommentConfig>) =>
        form.setData('config', { ...form.data.config, ...patch } as
            | WelcomeConfig
            | CommentConfig);

    function submit(e: React.FormEvent) {
        e.preventDefault();
        if (playbook) {
            form.patch(update.url(playbook.id), {
                preserveScroll: true,
                onSuccess: onClose,
            });
        }
    }

    return (
        <Sheet open={playbook !== null} onOpenChange={(o) => !o && onClose()}>
            <SheetContent className="sm:max-w-[560px]">
                {playbook ? (
                    <form
                        onSubmit={submit}
                        noValidate
                        className="flex h-full min-h-0 flex-col"
                    >
                        <SheetHeader>
                            <SheetTitle>
                                {t(`ai.playbooks.keys.${playbook.key}.title`)}
                            </SheetTitle>
                            <SheetDescription>
                                {t(`ai.playbooks.keys.${playbook.key}.desc`)}
                            </SheetDescription>
                        </SheetHeader>
                        <SheetBody className="flex flex-col gap-5">
                            <Switch
                                checked={form.data.enabled}
                                onCheckedChange={(v) =>
                                    form.setData('enabled', v)
                                }
                                label={
                                    form.data.enabled
                                        ? t('ai.playbooks.on')
                                        : t('ai.playbooks.off')
                                }
                            />
                            {playbook.key === 'welcome' ? (
                                <WelcomeFields
                                    config={form.data.config as WelcomeConfig}
                                    set={setConfig}
                                    errors={errors}
                                />
                            ) : (
                                <CommentFields
                                    config={form.data.config as CommentConfig}
                                    set={setConfig}
                                    errors={errors}
                                />
                            )}
                        </SheetBody>
                        <SheetFooter>
                            <Button
                                type="button"
                                variant="secondary"
                                onClick={onClose}
                            >
                                {t('ai.playbooks.cancel')}
                            </Button>
                            <Button type="submit" loading={form.processing}>
                                {t('ai.playbooks.save')}
                            </Button>
                        </SheetFooter>
                    </form>
                ) : null}
            </SheetContent>
        </Sheet>
    );
}

type FieldsProps<C> = {
    config: C;
    set: (patch: Partial<WelcomeConfig & CommentConfig>) => void;
    errors: Record<string, string | undefined>;
};

function ChannelChecks({
    value,
    options,
    onChange,
    label,
}: {
    value: string[];
    options: string[];
    onChange: (v: string[]) => void;
    label: string;
}) {
    const t = useT();

    return (
        <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-label text-primary">{label}</legend>
            {options.map((c) => (
                <Checkbox
                    key={c}
                    checked={value.includes(c)}
                    onCheckedChange={(v) =>
                        onChange(
                            v === true
                                ? [...new Set([...value, c])]
                                : value.filter((x) => x !== c),
                        )
                    }
                    label={t(`ai.channels.types.${c}`)}
                />
            ))}
        </fieldset>
    );
}

function WelcomeFields({ config, set, errors }: FieldsProps<WelcomeConfig>) {
    const t = useT();
    const qr = config.quick_replies ?? [];

    return (
        <>
            <Field
                label={t('ai.playbooks.welcome.message')}
                error={errors['config.message']}
                required
            >
                <Textarea
                    value={config.message ?? ''}
                    onChange={(e) => set({ message: e.target.value })}
                    maxLength={1000}
                    showCount
                    rows={4}
                    invalid={!!errors['config.message']}
                />
            </Field>
            <div className="flex flex-col gap-2">
                <span className="text-label text-primary">
                    {t('ai.playbooks.welcome.quick_replies')}
                </span>
                {qr.map((q, i) => (
                    <div key={i} className="flex items-center gap-2">
                        <Input
                            value={q.title}
                            aria-label={t(
                                'ai.playbooks.welcome.quick_reply_title',
                            )}
                            onChange={(e) =>
                                set({
                                    quick_replies: qr.map((x, j) =>
                                        j === i
                                            ? { ...x, title: e.target.value }
                                            : x,
                                    ),
                                })
                            }
                            maxLength={20}
                            invalid={
                                !!errors[`config.quick_replies.${i}.title`]
                            }
                        />
                        <IconButton
                            label={t('ai.instructions.remove_rule')}
                            icon={<Trash2 />}
                            size="sm"
                            onClick={() =>
                                set({
                                    quick_replies: qr.filter((_, j) => j !== i),
                                })
                            }
                        />
                    </div>
                ))}
                {qr.length < 13 ? (
                    <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="w-fit"
                        onClick={() =>
                            set({ quick_replies: [...qr, { title: '' }] })
                        }
                    >
                        <Plus /> {t('ai.playbooks.welcome.add_quick_reply')}
                    </Button>
                ) : null}
            </div>
            <ChannelChecks
                label={t('ai.playbooks.welcome.channels')}
                value={config.channels ?? []}
                options={['messenger', 'instagram', 'whatsapp']}
                onChange={(v) => set({ channels: v })}
            />
            <Switch
                checked={config.ai_continues ?? true}
                onCheckedChange={(v) => set({ ai_continues: v })}
                label={t('ai.playbooks.welcome.ai_continues')}
                tone="ai"
            />
        </>
    );
}

function CommentFields({ config, set, errors }: FieldsProps<CommentConfig>) {
    const t = useT();
    const replies = config.public_replies?.length
        ? config.public_replies
        : [''];

    return (
        <>
            <Field label={t('ai.playbooks.comment.trigger')}>
                <SegmentedControl
                    label={t('ai.playbooks.comment.trigger')}
                    value={config.trigger}
                    onValueChange={(v) => set({ trigger: v })}
                    options={(['any', 'keywords'] as const).map((v) => ({
                        value: v,
                        label: t(`ai.playbooks.comment.triggers.${v}`),
                    }))}
                    className="w-fit"
                />
            </Field>
            {config.trigger === 'keywords' ? (
                <Field
                    label={t('ai.playbooks.comment.keywords')}
                    error={errors['config.keywords']}
                >
                    <TagInput
                        value={config.keywords ?? []}
                        onChange={(v) => set({ keywords: v })}
                        placeholder={t(
                            'ai.playbooks.comment.keywords_placeholder',
                        )}
                        max={30}
                    />
                </Field>
            ) : null}
            <Field label={t('ai.playbooks.comment.scope')}>
                <SegmentedControl
                    label={t('ai.playbooks.comment.scope')}
                    value={config.post_scope?.type ?? 'all'}
                    onValueChange={(v) =>
                        set({
                            post_scope: {
                                type: v,
                                post_ids: config.post_scope?.post_ids ?? [],
                            },
                        })
                    }
                    options={(['all', 'posts'] as const).map((v) => ({
                        value: v,
                        label: t(`ai.playbooks.comment.scopes.${v}`),
                    }))}
                    className="w-fit"
                />
            </Field>
            {config.post_scope?.type === 'posts' ? (
                <Field label={t('ai.playbooks.comment.post_ids')}>
                    <TagInput
                        value={config.post_scope.post_ids}
                        onChange={(v) =>
                            set({ post_scope: { type: 'posts', post_ids: v } })
                        }
                        placeholder={t(
                            'ai.playbooks.comment.post_ids_placeholder',
                        )}
                        max={50}
                    />
                </Field>
            ) : null}
            <Switch
                checked={config.ai_public_reply}
                onCheckedChange={(v) => set({ ai_public_reply: v })}
                label={t('ai.playbooks.comment.ai_public')}
                tone="ai"
            />
            <div className="flex flex-col gap-2">
                <span className="text-label text-primary">
                    {t('ai.playbooks.comment.public_replies')}
                </span>
                {replies.map((r, i) => (
                    <div key={i} className="flex items-start gap-2">
                        <Textarea
                            value={r}
                            aria-label={t(
                                'ai.playbooks.comment.public_replies',
                            )}
                            onChange={(e) =>
                                set({
                                    public_replies: replies.map((x, j) =>
                                        j === i ? e.target.value : x,
                                    ),
                                })
                            }
                            placeholder={t(
                                'ai.playbooks.comment.public_placeholder',
                            )}
                            maxLength={300}
                            rows={2}
                            invalid={!!errors[`config.public_replies.${i}`]}
                        />
                        {replies.length > 1 ? (
                            <IconButton
                                label={t('ai.instructions.remove_rule')}
                                icon={<Trash2 />}
                                size="sm"
                                onClick={() =>
                                    set({
                                        public_replies: replies.filter(
                                            (_, j) => j !== i,
                                        ),
                                    })
                                }
                            />
                        ) : null}
                    </div>
                ))}
                {replies.length < 10 ? (
                    <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="w-fit"
                        onClick={() =>
                            set({ public_replies: [...replies, ''] })
                        }
                    >
                        <Plus /> {t('ai.playbooks.welcome.add_quick_reply')}
                    </Button>
                ) : null}
            </div>
            <Switch
                checked={config.ai_private_reply}
                onCheckedChange={(v) => set({ ai_private_reply: v })}
                label={t('ai.playbooks.comment.ai_private')}
                tone="ai"
            />
            <Field
                label={t('ai.playbooks.comment.private_message')}
                error={errors['config.private_message']}
            >
                <Textarea
                    value={config.private_message ?? ''}
                    onChange={(e) => set({ private_message: e.target.value })}
                    placeholder={t('ai.playbooks.comment.private_placeholder')}
                    maxLength={1000}
                    showCount
                    rows={3}
                />
            </Field>
            <Checkbox
                checked={config.hide_comment}
                onCheckedChange={(v) => set({ hide_comment: v === true })}
                label={
                    <span className="flex items-center gap-1">
                        <Hand className="size-3.5" aria-hidden />{' '}
                        {t('ai.playbooks.comment.hide_comment')}
                    </span>
                }
            />
            <ChannelChecks
                label={t('ai.playbooks.comment.channels')}
                value={config.channels ?? []}
                options={['fb_comments', 'instagram']}
                onChange={(v) => set({ channels: v })}
            />
        </>
    );
}

Playbooks.layout = () => ({
    breadcrumbs: [
        { label: translate('ai.playbooks.title'), href: playbooksRoute.url() },
    ],
});
