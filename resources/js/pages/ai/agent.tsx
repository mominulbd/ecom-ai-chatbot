import { Deferred, Head, Link, router, useForm } from '@inertiajs/react';
import {
    AlertCircle,
    Coins,
    FlaskConical,
    MessageSquareText,
    Sparkles,
    Upload,
} from 'lucide-react';
import * as React from 'react';
import {
    GuardrailsSection,
    HoursSection,
    InstructionsSection,
    ModelSection,
    PersonaPreview,
    PersonaSection,
} from '@/components/ai/agent-sections';
import type { ChannelRow, SettingsForm } from '@/components/ai/agent-sections';
import type {
    AiSettings,
    ProvidersPayload,
    UsageSummary,
} from '@/components/ai/types';
import { Alert } from '@/components/ui/alert';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { KpiCard } from '@/components/ui/kpi-card';
import { PageHeader } from '@/components/ui/page-header';
import { Skeleton } from '@/components/ui/skeleton';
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
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { t as translate, useT } from '@/i18n';
import { formatNumber } from '@/lib/format';
import { persona, testLab } from '@/routes/ai';
import { update as updateChannel } from '@/routes/ai/channels';
import { update } from '@/routes/ai/settings';

type Tab =
    | 'persona'
    | 'instructions'
    | 'guardrails'
    | 'model'
    | 'hours'
    | 'usage';

type Props = {
    settings: AiSettings;
    providers: ProvidersPayload;
    channels: ChannelRow[];
    usage?: UsageSummary;
    canManage: boolean;
    tab: Tab;
};

const TABS: Tab[] = [
    'persona',
    'instructions',
    'guardrails',
    'model',
    'hours',
    'usage',
];

function toForm(s: AiSettings): SettingsForm {
    const { id: _id, avatar_url: _a, updated_at: _u, ...rest } = s;

    return rest;
}

const formatTaka = (v: number) => `৳${formatNumber(Math.round(v * 100) / 100)}`;

/** AI Agent — Figma 06 AI Agent: Persona & Language 33:19819, Instructions 33:28160, Guardrails & Handoff 33:51606, Usage 36:78481. */
export default function AiAgent({
    settings,
    providers,
    channels,
    usage,
    canManage,
    tab: initialTab,
}: Props) {
    const t = useT();
    const [tab, setTab] = React.useState<Tab>(initialTab);
    const disabled = !canManage;
    const form = useForm<SettingsForm>(toForm(settings));
    const errors = form.errors as Record<string, string | undefined>;
    const set = React.useCallback(
        <K extends keyof SettingsForm>(key: K, value: SettingsForm[K]) =>
            form.setData(key, value as never),
        [form],
    );
    const fileRef = React.useRef<HTMLInputElement>(null);
    const [uploading, setUploading] = React.useState(false);

    function save(thenTest = false) {
        form.patch(update.url(), {
            preserveScroll: true,
            onSuccess: () => {
                form.setDefaults();
                if (thenTest) {
                    router.visit(testLab.url());
                }
            },
        });
    }

    function changeTab(v: string) {
        setTab(v as Tab);
        window.history.replaceState(
            window.history.state,
            '',
            persona.url({ query: { tab: v } }),
        );
    }

    function uploadAvatar(file: File | undefined) {
        if (!file) {
            return;
        }
        setUploading(true);
        router.post(
            update.url(),
            { _method: 'patch', avatar: file },
            {
                forceFormData: true,
                preserveScroll: true,
                preserveState: true,
                only: ['settings', 'flash'],
                onFinish: () => setUploading(false),
            },
        );
    }

    const name = form.data.assistant_name || form.data.business_name;
    const avatar = (
        <div className="flex items-end gap-3">
            <Avatar size="xl" name={name} src={settings.avatar_url} />
            {canManage ? (
                <>
                    <input
                        ref={fileRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => uploadAvatar(e.target.files?.[0])}
                    />
                    <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        loading={uploading}
                        onClick={() => fileRef.current?.click()}
                    >
                        <Upload /> {t('ai.persona.avatar_upload')}
                    </Button>
                </>
            ) : null}
        </div>
    );

    return (
        <div className="flex flex-col gap-6 pb-24">
            <Head title={t('ai.title')} />
            <PageHeader
                title={t('ai.title')}
                description={t('ai.description')}
                meta={
                    <Badge
                        tone={form.data.enabled ? 'ai' : 'neutral'}
                        dot
                        pulse={form.data.enabled}
                    >
                        {form.data.enabled
                            ? t('ai.status.on')
                            : t('ai.status.off')}
                    </Badge>
                }
                actions={
                    <>
                        <Switch
                            checked={form.data.enabled}
                            onCheckedChange={(v) => set('enabled', v)}
                            disabled={disabled}
                            label={t('ai.status.master')}
                            tone="ai"
                        />
                        <Button variant="secondary" asChild>
                            <Link href={testLab.url()}>
                                <FlaskConical /> {t('ai.tabs.test_lab')}
                            </Link>
                        </Button>
                    </>
                }
            >
                <Tabs value={tab} onValueChange={changeTab}>
                    <TabsList className="overflow-x-auto">
                        {TABS.map((k) => (
                            <TabsTrigger key={k} value={k}>
                                {t(`ai.tabs.${k}`)}
                            </TabsTrigger>
                        ))}
                    </TabsList>
                </Tabs>
            </PageHeader>

            {disabled ? <Alert type="info" title={t('ai.read_only')} /> : null}

            {tab === 'persona' ? (
                <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
                    <PersonaSection
                        data={form.data}
                        set={set}
                        errors={errors}
                        disabled={disabled}
                        avatar={avatar}
                    />
                    <div className="xl:sticky xl:top-20 xl:self-start">
                        <PersonaPreview
                            data={form.data}
                            avatarUrl={settings.avatar_url}
                        />
                    </div>
                </div>
            ) : null}
            {tab === 'instructions' ? (
                <InstructionsSection
                    data={form.data}
                    set={set}
                    errors={errors}
                    disabled={disabled}
                />
            ) : null}
            {tab === 'guardrails' ? (
                <GuardrailsSection
                    data={form.data}
                    set={set}
                    errors={errors}
                    disabled={disabled}
                />
            ) : null}
            {tab === 'model' ? (
                <ModelSection
                    data={form.data}
                    set={set}
                    errors={errors}
                    disabled={disabled}
                    providers={providers}
                />
            ) : null}
            {tab === 'hours' ? (
                <HoursSection
                    data={form.data}
                    set={set}
                    errors={errors}
                    disabled={disabled}
                    channels={channels}
                    onToggleChannel={(c, on) =>
                        router.patch(
                            updateChannel.url(c.id),
                            { ai_enabled: on },
                            {
                                preserveScroll: true,
                                only: ['channels', 'flash'],
                            },
                        )
                    }
                />
            ) : null}
            {tab === 'usage' ? (
                <Deferred data="usage" fallback={<UsageSkeleton />}>
                    <UsagePanel usage={usage} />
                </Deferred>
            ) : null}

            {form.isDirty && canManage ? (
                <div className="fixed inset-x-4 bottom-4 z-30 md:start-[calc(var(--sidebar-width,16rem)+2rem)] md:end-8">
                    <div className="flex flex-col gap-3 rounded-lg bg-inverse px-5 py-3 text-inverse shadow-lg sm:flex-row sm:items-center">
                        <span className="flex flex-1 items-center gap-2 text-label-lg">
                            <AlertCircle className="size-5" aria-hidden />{' '}
                            {t('ai.save_bar.unsaved')}
                        </span>
                        <div className="flex items-center gap-2">
                            <Button
                                variant="ghost"
                                className="text-inverse hover:bg-transparent hover:underline"
                                onClick={() => form.reset()}
                            >
                                {t('ai.save_bar.discard')}
                            </Button>
                            <Button
                                variant="secondary"
                                loading={form.processing}
                                onClick={() => save(false)}
                            >
                                {t('ai.save_bar.save')}
                            </Button>
                            <Button
                                loading={form.processing}
                                onClick={() => save(true)}
                            >
                                <Sparkles /> {t('ai.save_bar.save_and_test')}
                            </Button>
                        </div>
                    </div>
                </div>
            ) : null}
        </div>
    );
}

function UsageSkeleton() {
    return (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
                <KpiCard
                    key={i}
                    label={<Skeleton className="h-4 w-20" />}
                    value=""
                    loading
                />
            ))}
        </div>
    );
}

function UsagePanel({ usage }: { usage?: UsageSummary }) {
    const t = useT();
    if (!usage) {
        return (
            <EmptyState
                icon={<AlertCircle />}
                tone="danger"
                title={t('ai.usage.error')}
                size="sm"
            />
        );
    }

    return (
        <div className="flex flex-col gap-6">
            <div className="flex items-center justify-between gap-4">
                <h2 className="text-h4 text-primary">{t('ai.usage.title')}</h2>
                <span className="text-caption text-tertiary">
                    {t('ai.usage.rate', { rate: usage.usd_to_bdt })}
                </span>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <KpiCard
                    label={t('ai.usage.replies')}
                    value={formatNumber(usage.replies)}
                    icon={<MessageSquareText />}
                    iconTone="ai"
                    comparison={t('ai.usage.calls', { count: usage.calls })}
                />
                <KpiCard
                    label={t('ai.usage.tokens')}
                    value={formatNumber(usage.tokens.total)}
                    icon={<Sparkles />}
                />
                <KpiCard
                    label={t('ai.usage.cost')}
                    value={formatTaka(usage.cost_bdt)}
                    icon={<Coins />}
                    iconTone="success"
                />
                <KpiCard
                    label={t('ai.usage.cost_per_reply')}
                    value={
                        usage.cost_per_reply_bdt === null
                            ? '—'
                            : formatTaka(usage.cost_per_reply_bdt)
                    }
                    icon={<Coins />}
                    iconTone="info"
                    comparison={`${t('ai.usage.failed')}: ${formatNumber(usage.failed_calls)}`}
                />
            </div>
            {usage.by_provider.length === 0 ? (
                <EmptyState
                    icon={<Sparkles />}
                    tone="ai"
                    title={t('ai.usage.empty')}
                    size="sm"
                />
            ) : (
                <TableContainer>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>{t('ai.usage.provider')}</TableHead>
                                <TableHead align="end">
                                    {t('ai.usage.replies')}
                                </TableHead>
                                <TableHead align="end">
                                    {t('ai.usage.tokens')}
                                </TableHead>
                                <TableHead align="end">
                                    {t('ai.usage.failed')}
                                </TableHead>
                                <TableHead align="end">
                                    {t('ai.usage.cost')}
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {usage.by_provider.map((p) => (
                                <TableRow key={p.provider}>
                                    <TableCell className="text-label-lg">
                                        {translate(
                                            `ai.providers.${p.provider}`,
                                        )}
                                    </TableCell>
                                    <TableCell align="end">
                                        {formatNumber(p.replies)}
                                    </TableCell>
                                    <TableCell align="end">
                                        {formatNumber(
                                            p.input_tokens + p.output_tokens,
                                        )}
                                    </TableCell>
                                    <TableCell align="end">
                                        {formatNumber(p.failed_calls)}
                                    </TableCell>
                                    <TableCell align="end">
                                        {formatTaka(p.cost_bdt)}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </TableContainer>
            )}
        </div>
    );
}

AiAgent.layout = () => ({
    breadcrumbs: [{ label: translate('ai.title'), href: persona.url() }],
});
