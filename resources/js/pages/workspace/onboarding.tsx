import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import {
    ArrowLeft,
    ArrowRight,
    Bot,
    Check,
    CircleCheck,
    Clock,
    Eye,
    Globe,
    Info,
    Languages,
    Mail,
    Play,
    Send,
    ShieldCheck,
    Sparkles,
    TrendingUp,
    UsersRound,
} from 'lucide-react';
import * as React from 'react';
import { Alert } from '@/components/ui/alert';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ChannelLogo } from '@/components/ui/channel-icon';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { TagInput } from '@/components/ui/tag-input';
import { switchLocale } from '@/components/shell/locale-switcher';
import { t as translate, useLocale, useT } from '@/i18n';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { dashboard, onboarding } from '@/routes';
import invitations from '@/routes/invitations';
import onboardingRoutes from '@/routes/onboarding';
import workspaceRoutes from '@/routes/workspace';
import type { SharedProps } from '@/types';

type Member = {
    id: string;
    name: string | null;
    email: string | null;
    avatar_url: string | null;
    role: string;
    is_you: boolean;
};
type Invite = { id: string; email: string; role: string; status: string };
type ChannelRow = { id: string; type: string; name: string; status: string };

type Props = {
    step: number;
    totalSteps: number;
    workspace: { id: string; name: string; onboarded_at: string | null } | null;
    businessTypes: string[];
    districts: string[];
    hasOtherWorkspaces: boolean;
    pendingInvitation?: {
        id: string;
        workspace: string;
        inviter: string | null;
        role: string;
    } | null;
    channelsUrl: string;
    tutorialsUrl: string;
    canManageTeam?: boolean;
    members?: Member[];
    invitations?: Invite[];
    channels?: ChannelRow[];
};

const STEP_KEYS = ['welcome', 'business', 'team', 'channel', 'done'] as const;

const go = (step: number, extra: Record<string, string> = {}) =>
    router.get(onboarding.url({ query: { step: String(step), ...extra } }));

/**
 * Onboarding wizard — Figma 02 Onboarding: Welcome (33:44663), Business setup (33:61591), then team invite,
 * first channel (links to Channels) and done. Step 2 creates the workspace.
 */
export default function Onboarding(props: Props) {
    const t = useT();
    const key = STEP_KEYS[props.step - 1] ?? 'welcome';

    return (
        <>
            <Head title={t('workspace.onboarding.title')} />
            {key === 'welcome' ? <WelcomeStep {...props} /> : null}
            {key === 'business' ? <BusinessStep {...props} /> : null}
            {key === 'team' ? <TeamStep {...props} /> : null}
            {key === 'channel' ? <ChannelStep {...props} /> : null}
            {key === 'done' ? <DoneStep {...props} /> : null}
        </>
    );
}

Onboarding.layout = (props: Props) => ({
    step: props.step,
    totalSteps: props.totalSteps,
    stepLabel: translate(
        `workspace.onboarding.steps.${STEP_KEYS[props.step - 1] ?? 'welcome'}`,
    ),
    skipHref: props.workspace ? dashboard.url() : undefined,
    width: 'wide' as const,
});

/* ---------------------------------------------------------------- 1 · Welcome */

function WelcomeStep({
    pendingInvitation,
    hasOtherWorkspaces,
    tutorialsUrl,
}: Props) {
    const t = useT();
    const locale = useLocale();
    const user = usePage<SharedProps>().props.auth.user;
    const first = (user?.name ?? '').split(' ')[0];

    const plan = [
        { key: 'business', icon: <Globe />, min: 2 },
        { key: 'team', icon: <UsersRound />, min: 1 },
        { key: 'channel', icon: <Send />, min: 3 },
        { key: 'ai', icon: <Sparkles />, min: 4 },
    ];

    return (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_400px]">
            <div className="flex flex-col gap-6">
                {pendingInvitation ? (
                    <Alert
                        type="info"
                        title={t('workspace.onboarding.welcome.invited_title', {
                            workspace: pendingInvitation.workspace,
                        })}
                        description={t(
                            'workspace.onboarding.welcome.invited_body',
                            {
                                inviter: pendingInvitation.inviter ?? '—',
                                role: t(
                                    `workspace.team.roles.${pendingInvitation.role}`,
                                ),
                            },
                        )}
                        action={
                            <Button
                                size="sm"
                                onClick={() =>
                                    router.post(
                                        invitations.acceptOwn.url(
                                            pendingInvitation.id,
                                        ),
                                    )
                                }
                            >
                                {t(
                                    'workspace.onboarding.welcome.invited_join',
                                    { workspace: pendingInvitation.workspace },
                                )}
                            </Button>
                        }
                    />
                ) : null}
                <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="brand" dot>
                        {t('workspace.onboarding.welcome.trial')}
                    </Badge>
                    <span className="text-caption text-secondary">
                        {t('workspace.onboarding.welcome.no_payment')}
                    </span>
                </div>
                <div className="flex flex-col gap-3">
                    <h1 className="text-h1 text-primary">
                        {t('workspace.onboarding.welcome.title', {
                            name: first,
                        })}
                    </h1>
                    <p className="text-body-lg text-secondary">
                        {t('workspace.onboarding.welcome.subtitle')}
                    </p>
                </div>

                <Card className="flex flex-col gap-5 p-6">
                    <div className="flex items-start justify-between gap-4">
                        <div className="flex flex-col gap-1">
                            <h2 className="text-h4 text-primary">
                                {t(
                                    'workspace.onboarding.welcome.language_title',
                                )}
                            </h2>
                            <p className="text-body-sm text-secondary">
                                {t(
                                    'workspace.onboarding.welcome.language_hint',
                                )}
                            </p>
                        </div>
                        <Languages
                            className="size-6 text-brand-text"
                            aria-hidden
                        />
                    </div>
                    <div
                        role="radiogroup"
                        className="grid gap-4 sm:grid-cols-2"
                    >
                        {(['bn', 'en'] as const).map((l) => {
                            const selected = locale === l;

                            return (
                                <button
                                    key={l}
                                    type="button"
                                    role="radio"
                                    aria-checked={selected}
                                    onClick={() => !selected && switchLocale(l)}
                                    className={cn(
                                        'flex flex-col gap-3 rounded-xl border p-5 text-start transition-colors outline-none focus-visible:shadow-focus',
                                        selected
                                            ? 'border-2 border-focus bg-brand-subtle'
                                            : 'border-default bg-surface hover:bg-hover',
                                    )}
                                >
                                    <span className="flex items-center justify-between">
                                        <span
                                            className={cn(
                                                'flex size-10 items-center justify-center rounded-md text-title',
                                                selected
                                                    ? 'bg-brand text-on-brand'
                                                    : 'bg-subtle text-secondary',
                                            )}
                                            aria-hidden
                                        >
                                            {l === 'bn' ? 'অ' : 'A'}
                                        </span>
                                        <span
                                            aria-hidden
                                            className={cn(
                                                'size-4 rounded-full border border-control bg-surface',
                                                selected &&
                                                    'border-[5px] border-brand',
                                            )}
                                        />
                                    </span>
                                    <span className="text-title text-primary">
                                        {t(
                                            `workspace.onboarding.welcome.${l}_title`,
                                        )}
                                    </span>
                                    <span className="text-body-sm text-secondary">
                                        {t(
                                            `workspace.onboarding.welcome.${l}_desc`,
                                        )}
                                    </span>
                                    <span className="rounded-md border border-subtle bg-surface px-3 py-2 text-body-sm text-secondary">
                                        {t(
                                            `workspace.onboarding.welcome.${l}_sample`,
                                        )}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                    <p className="flex items-start gap-2 rounded-lg bg-accent-subtle p-4 text-body-sm text-accent-text">
                        <Sparkles
                            className="mt-0.5 size-4 shrink-0"
                            aria-hidden
                        />
                        {t('workspace.onboarding.welcome.ai_language_tip')}
                    </p>
                </Card>

                <Card className="flex flex-col gap-2 p-6">
                    <h2 className="pb-2 text-h4 text-primary">
                        {t('workspace.onboarding.welcome.plan_title')}
                    </h2>
                    {plan.map((p) => (
                        <div
                            key={p.key}
                            className="flex items-center gap-3 py-3"
                        >
                            <span
                                className="flex size-8 items-center justify-center rounded-md bg-brand-subtle text-brand-text [&_svg]:size-4"
                                aria-hidden
                            >
                                {p.icon}
                            </span>
                            <span className="flex-1 text-body text-primary">
                                {t(
                                    `workspace.onboarding.welcome.plan.${p.key}`,
                                )}
                            </span>
                            <span className="flex items-center gap-1 text-caption text-secondary">
                                <Clock className="size-4" aria-hidden />
                                {t('workspace.onboarding.welcome.minutes', {
                                    count: p.min,
                                })}
                            </span>
                        </div>
                    ))}
                </Card>

                <div className="flex flex-wrap gap-3">
                    <Button
                        size="lg"
                        trailingIcon={<ArrowRight />}
                        onClick={() =>
                            go(2, hasOtherWorkspaces ? { new: '1' } : {})
                        }
                    >
                        {t('workspace.onboarding.welcome.start')}
                    </Button>
                </div>
            </div>

            <aside className="flex flex-col gap-4">
                <Card className="overflow-hidden p-0">
                    <div className="flex h-[200px] flex-col items-center justify-center gap-3 bg-brand-subtle">
                        <span
                            className="flex size-14 items-center justify-center rounded-full bg-brand text-on-brand"
                            aria-hidden
                        >
                            <Play className="size-6" />
                        </span>
                        <span className="text-label text-brand-text">
                            {t('workspace.onboarding.welcome.video_caption')}
                        </span>
                    </div>
                    <div className="flex flex-col gap-2 p-4">
                        <h2 className="text-title text-primary">
                            {t('workspace.onboarding.welcome.video_title')}
                        </h2>
                        <p className="text-body-sm text-secondary">
                            {t('workspace.onboarding.welcome.video_desc')}
                        </p>
                        <Link
                            href={tutorialsUrl}
                            className="flex w-fit items-center gap-1.5 rounded-xs text-label text-link outline-none hover:underline focus-visible:shadow-focus"
                        >
                            <Play className="size-3.5" aria-hidden />
                            {t('workspace.onboarding.welcome.video_cta')}
                        </Link>
                    </div>
                </Card>
                <Card className="flex flex-col gap-3 p-4">
                    <div className="flex items-center gap-2">
                        <ChannelLogo
                            channel="messenger"
                            size={20}
                            plate={false}
                        />
                        <span className="flex-1 text-label text-primary">
                            {t('workspace.onboarding.welcome.chat_title')}
                        </span>
                        <Badge size="sm" tone="ai">
                            AI
                        </Badge>
                    </div>
                    <p className="w-fit max-w-[85%] rounded-lg bg-subtle px-3 py-2 text-body-sm text-primary">
                        {t('workspace.onboarding.welcome.chat_question')}
                    </p>
                    <p className="flex items-center justify-end gap-1 text-label-sm text-accent-text">
                        <Sparkles className="size-3.5" aria-hidden />
                        {t('workspace.onboarding.welcome.chat_ai_label')}
                    </p>
                    <p className="ms-auto max-w-[85%] rounded-lg bg-accent-subtle px-3 py-2 text-body-sm text-primary">
                        {t('workspace.onboarding.welcome.chat_answer')}
                    </p>
                    <p className="flex items-center gap-2 rounded-lg bg-brand-subtle p-3 text-caption text-brand-text">
                        <TrendingUp className="size-4 shrink-0" aria-hidden />
                        {t('workspace.onboarding.welcome.chat_insight')}
                    </p>
                </Card>
            </aside>
        </div>
    );
}

/* ---------------------------------------------------------------- 2 · Business */

type BusinessForm = {
    name: string;
    website: string;
    business_type: string;
    phone: string;
    district: string;
    logo: File | null;
    order_keywords: string[];
    team_size: string;
    monthly_orders: string;
    default_locale: string;
};

function BusinessStep({ businessTypes, districts, hasOtherWorkspaces }: Props) {
    const t = useT();
    const locale = useLocale();
    const form = useForm<BusinessForm>({
        name: '',
        website: '',
        business_type: 'fashion',
        phone: '',
        district: '',
        logo: null,
        order_keywords: t(
            'workspace.onboarding.business.keywords_default',
        ).split(','),
        team_size: '',
        monthly_orders: '',
        default_locale: locale,
    });
    const [preview, setPreview] = React.useState<string | null>(null);

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        form.post(onboardingRoutes.workspace.store.url(), {
            forceFormData: true,
        });
    };

    const examples = [
        { key: 'order1', tag: 'order', tone: 'success' as const },
        { key: 'order2', tag: 'order', tone: 'success' as const },
        { key: 'question', tag: 'question', tone: 'info' as const },
        { key: 'handoff', tag: 'handoff', tone: 'warning' as const },
    ];
    const filled = (
        ['name', 'business_type', 'phone', 'district'] as const
    ).filter((k) => form.data[k]).length;

    return (
        <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-2">
                <h1 className="text-h2 text-primary">
                    {t('workspace.onboarding.business.title')}
                </h1>
                <p className="text-body-lg text-secondary">
                    {t('workspace.onboarding.business.subtitle')}
                </p>
            </div>
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
                <Card className="p-6">
                    <form
                        onSubmit={submit}
                        className="flex flex-col gap-6"
                        noValidate
                    >
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Field
                                label={t('workspace.onboarding.business.name')}
                                hint={t(
                                    'workspace.onboarding.business.name_hint',
                                )}
                                error={form.errors.name}
                                required
                            >
                                <Input
                                    value={form.data.name}
                                    onChange={(e) =>
                                        form.setData('name', e.target.value)
                                    }
                                    placeholder={t(
                                        'workspace.onboarding.business.name_placeholder',
                                    )}
                                    invalid={Boolean(form.errors.name)}
                                    autoFocus
                                />
                            </Field>
                            <Field
                                label={t(
                                    'workspace.onboarding.business.website',
                                )}
                                error={form.errors.website}
                            >
                                <Input
                                    leadingIcon={<Globe />}
                                    value={form.data.website}
                                    onChange={(e) =>
                                        form.setData('website', e.target.value)
                                    }
                                    placeholder={t(
                                        'workspace.onboarding.business.website_placeholder',
                                    )}
                                />
                            </Field>
                        </div>

                        <fieldset className="flex flex-col gap-3">
                            <legend className="mb-3 text-label-lg text-primary">
                                {t('workspace.onboarding.business.type')}
                            </legend>
                            <div className="flex flex-wrap gap-2">
                                {businessTypes.map((type) => {
                                    const selected =
                                        form.data.business_type === type;

                                    return (
                                        <button
                                            key={type}
                                            type="button"
                                            aria-pressed={selected}
                                            onClick={() =>
                                                form.setData(
                                                    'business_type',
                                                    type,
                                                )
                                            }
                                            className={cn(
                                                'inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-label transition-colors outline-none focus-visible:shadow-focus',
                                                selected
                                                    ? 'border-focus bg-brand-subtle text-brand-text'
                                                    : 'border-default bg-surface text-primary hover:bg-hover',
                                            )}
                                        >
                                            {selected ? (
                                                <Check
                                                    className="size-4"
                                                    aria-hidden
                                                />
                                            ) : null}
                                            {t(
                                                `workspace.onboarding.business.types.${type}`,
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        </fieldset>

                        <div className="grid gap-4 sm:grid-cols-2">
                            <Field
                                label={t('workspace.onboarding.business.phone')}
                                hint={t(
                                    'workspace.onboarding.business.phone_hint',
                                )}
                                error={form.errors.phone}
                            >
                                <Input
                                    type="tel"
                                    inputMode="tel"
                                    prefix="+880"
                                    value={form.data.phone}
                                    onChange={(e) =>
                                        form.setData('phone', e.target.value)
                                    }
                                    placeholder="1711-234567"
                                    invalid={Boolean(form.errors.phone)}
                                />
                            </Field>
                            <Field
                                label={t(
                                    'workspace.onboarding.business.district',
                                )}
                                error={form.errors.district}
                            >
                                <Select
                                    value={form.data.district}
                                    onValueChange={(v) =>
                                        form.setData('district', v)
                                    }
                                >
                                    <SelectTrigger
                                        invalid={Boolean(form.errors.district)}
                                    >
                                        <SelectValue
                                            placeholder={t(
                                                'workspace.onboarding.business.district_placeholder',
                                            )}
                                        />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {districts.map((d) => (
                                            <SelectItem key={d} value={d}>
                                                {d}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </Field>
                        </div>

                        <Field
                            label={t('workspace.onboarding.business.logo')}
                            hint={t('workspace.onboarding.business.logo_hint')}
                            error={form.errors.logo}
                        >
                            {(ids) => (
                                <div className="flex items-center gap-4">
                                    <Avatar
                                        name={form.data.name || '?'}
                                        src={preview}
                                        size="xl"
                                        shape="square"
                                    />
                                    <label className="inline-flex h-10 cursor-pointer items-center rounded-md border border-control bg-surface px-4 text-label-lg text-primary focus-within:shadow-focus hover:bg-hover">
                                        {t(
                                            'workspace.onboarding.business.logo_change',
                                        )}
                                        <input
                                            {...ids}
                                            type="file"
                                            accept="image/png,image/jpeg,image/webp"
                                            className="sr-only"
                                            onChange={(e) => {
                                                const file =
                                                    e.target.files?.[0] ?? null;
                                                form.setData('logo', file);
                                                setPreview(
                                                    file
                                                        ? URL.createObjectURL(
                                                              file,
                                                          )
                                                        : null,
                                                );
                                            }}
                                        />
                                    </label>
                                    {form.data.logo ? (
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            onClick={() => {
                                                form.setData('logo', null);
                                                setPreview(null);
                                            }}
                                        >
                                            {t(
                                                'workspace.onboarding.business.logo_remove',
                                            )}
                                        </Button>
                                    ) : null}
                                </div>
                            )}
                        </Field>

                        <Field
                            label={t('workspace.onboarding.business.keywords')}
                            hint={t(
                                'workspace.onboarding.business.keywords_hint',
                            )}
                            error={form.errors.order_keywords}
                        >
                            <TagInput
                                value={form.data.order_keywords}
                                onChange={(tags) =>
                                    form.setData('order_keywords', tags)
                                }
                                placeholder={t(
                                    'workspace.onboarding.business.keywords_placeholder',
                                )}
                                max={20}
                            />
                        </Field>

                        <div className="grid gap-4 sm:grid-cols-2">
                            <Field
                                label={t(
                                    'workspace.onboarding.business.team_size',
                                )}
                            >
                                <Select
                                    value={form.data.team_size}
                                    onValueChange={(v) =>
                                        form.setData('team_size', v)
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue placeholder="—" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {['1', '2-3', '3-5', '6-10', '10+'].map(
                                            (v) => (
                                                <SelectItem key={v} value={v}>
                                                    {t(
                                                        `workspace.onboarding.business.team_sizes.${v}`,
                                                    )}
                                                </SelectItem>
                                            ),
                                        )}
                                    </SelectContent>
                                </Select>
                            </Field>
                            <Field
                                label={t(
                                    'workspace.onboarding.business.monthly_orders',
                                )}
                            >
                                <Select
                                    value={form.data.monthly_orders}
                                    onValueChange={(v) =>
                                        form.setData('monthly_orders', v)
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue placeholder="—" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {[
                                            '0-100',
                                            '100-300',
                                            '300-1000',
                                            '1000+',
                                        ].map((v) => (
                                            <SelectItem key={v} value={v}>
                                                {t(
                                                    `workspace.onboarding.business.order_ranges.${v}`,
                                                )}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </Field>
                        </div>

                        <div className="flex items-center justify-between gap-3 border-t border-default pt-6">
                            <Button
                                type="button"
                                variant="ghost"
                                leadingIcon={<ArrowLeft />}
                                onClick={() =>
                                    go(
                                        1,
                                        hasOtherWorkspaces ? { new: '1' } : {},
                                    )
                                }
                            >
                                {t('workspace.onboarding.business.back')}
                            </Button>
                            <Button
                                type="submit"
                                trailingIcon={<ArrowRight />}
                                loading={form.processing}
                            >
                                {t('workspace.onboarding.business.next')}
                            </Button>
                        </div>
                    </form>
                </Card>

                <aside className="flex flex-col gap-4">
                    <div className="flex flex-col gap-3 rounded-xl bg-accent-subtle p-4">
                        <h2 className="flex items-center gap-2 text-title text-accent-text">
                            <Sparkles className="size-5" aria-hidden />
                            {t('workspace.onboarding.business.ai_title')}
                        </h2>
                        {examples.map((ex) => (
                            <div
                                key={ex.key}
                                className="flex flex-col gap-2 rounded-lg bg-surface p-3"
                            >
                                <p className="text-body text-primary">
                                    {t(
                                        `workspace.onboarding.business.ai_examples.${ex.key}`,
                                    )}
                                </p>
                                <Badge
                                    size="sm"
                                    dot
                                    tone={ex.tone}
                                    className="w-fit"
                                >
                                    {t(
                                        `workspace.onboarding.business.ai_tags.${ex.tag}`,
                                    )}
                                </Badge>
                            </div>
                        ))}
                    </div>
                    <Card className="flex flex-col gap-2 p-4">
                        <h2 className="flex items-center gap-2 text-title text-primary">
                            <Info
                                className="size-5 text-brand-text"
                                aria-hidden
                            />
                            {t('workspace.onboarding.business.tip_title')}
                        </h2>
                        <p className="text-body-sm text-secondary">
                            {t('workspace.onboarding.business.tip_body')}
                        </p>
                    </Card>
                    <Card className="flex flex-col gap-3 p-4">
                        <div className="flex items-center justify-between">
                            <span className="text-label-lg text-primary">
                                {t('workspace.onboarding.business.progress')}
                            </span>
                            <span className="text-label text-brand-text">
                                {formatNumber(20 + filled * 5)}%
                            </span>
                        </div>
                        <Progress value={20 + filled * 5} />
                        <span className="text-caption text-secondary">
                            {t('workspace.onboarding.business.progress_left', {
                                count: 8,
                            })}
                        </span>
                    </Card>
                </aside>
            </div>
        </div>
    );
}

/* ---------------------------------------------------------------- 3 · Team */

function TeamStep({
    members = [],
    invitations: invites = [],
    canManageTeam,
}: Props) {
    const t = useT();
    const form = useForm<{ emails: string; role: 'admin' | 'agent' }>({
        emails: '',
        role: 'agent',
    });
    const emailError =
        form.errors.emails ??
        Object.entries(form.errors).find(([k]) => k.startsWith('emails.'))?.[1];

    return (
        <div className="mx-auto flex w-full max-w-[720px] flex-col gap-6">
            <div className="flex flex-col gap-2">
                <h1 className="text-h2 text-primary">
                    {t('workspace.onboarding.team.title')}
                </h1>
                <p className="text-body-lg text-secondary">
                    {t('workspace.onboarding.team.subtitle')}
                </p>
            </div>
            <Card className="flex flex-col gap-5 p-6">
                {canManageTeam ? (
                    <form
                        className="flex flex-col gap-4"
                        onSubmit={(e) => {
                            e.preventDefault();
                            form.post(
                                workspaceRoutes.team.invitations.store.url(),
                                {
                                    preserveScroll: true,
                                    onSuccess: () => form.reset('emails'),
                                },
                            );
                        }}
                    >
                        <Field
                            label={t('workspace.onboarding.team.emails')}
                            hint={t('workspace.onboarding.team.emails_hint')}
                            error={emailError}
                        >
                            <Input
                                leadingIcon={<Mail />}
                                value={form.data.emails}
                                onChange={(e) =>
                                    form.setData('emails', e.target.value)
                                }
                                placeholder={t(
                                    'workspace.onboarding.team.emails_placeholder',
                                )}
                                invalid={Boolean(emailError)}
                            />
                        </Field>
                        <div className="flex flex-wrap items-end gap-3">
                            <Field
                                label={t('workspace.onboarding.team.role')}
                                className="w-48"
                            >
                                <Select
                                    value={form.data.role}
                                    onValueChange={(v) =>
                                        form.setData(
                                            'role',
                                            v as 'admin' | 'agent',
                                        )
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="agent">
                                            {t('workspace.team.roles.agent')}
                                        </SelectItem>
                                        <SelectItem value="admin">
                                            {t('workspace.team.roles.admin')}
                                        </SelectItem>
                                    </SelectContent>
                                </Select>
                            </Field>
                            <Button
                                type="submit"
                                leadingIcon={<Send />}
                                loading={form.processing}
                                disabled={!form.data.emails.trim()}
                            >
                                {t('workspace.onboarding.team.send')}
                            </Button>
                        </div>
                    </form>
                ) : (
                    <Alert
                        type="info"
                        description={t(
                            'workspace.onboarding.team.no_permission',
                        )}
                    />
                )}
                <div className="flex flex-col gap-2 border-t border-default pt-4">
                    <p className="text-overline text-tertiary text-overline-case">
                        {t('workspace.onboarding.team.members')}
                    </p>
                    <ul className="flex flex-col">
                        {members.map((m) => (
                            <li
                                key={m.id}
                                className="flex items-center gap-3 py-2"
                            >
                                <Avatar
                                    name={m.name}
                                    src={m.avatar_url}
                                    size="sm"
                                />
                                <span className="flex-1 text-body text-primary">
                                    {m.name}{' '}
                                    <span className="text-caption text-secondary">
                                        {m.email}
                                    </span>
                                </span>
                                {m.is_you ? (
                                    <Badge size="sm">
                                        {t('workspace.onboarding.team.you')}
                                    </Badge>
                                ) : null}
                                <Badge
                                    size="sm"
                                    tone={
                                        m.role === 'owner' ? 'brand' : 'neutral'
                                    }
                                >
                                    {t(`workspace.team.roles.${m.role}`)}
                                </Badge>
                            </li>
                        ))}
                        {invites.map((i) => (
                            <li
                                key={i.id}
                                className="flex items-center gap-3 py-2"
                            >
                                <span className="flex size-8 items-center justify-center rounded-full bg-muted text-secondary">
                                    <Mail className="size-4" aria-hidden />
                                </span>
                                <span className="flex-1 text-body text-primary">
                                    {i.email}
                                </span>
                                <Badge size="sm" dot tone="warning">
                                    {t('workspace.onboarding.team.pending')}
                                </Badge>
                                <Badge size="sm">
                                    {t(`workspace.team.roles.${i.role}`)}
                                </Badge>
                            </li>
                        ))}
                    </ul>
                </div>
                {invites.length === 0 ? (
                    <p className="text-body-sm text-secondary">
                        {t('workspace.onboarding.team.solo_hint')}
                    </p>
                ) : null}
            </Card>
            <StepNav
                back={() => go(1)}
                next={() => go(4)}
                nextLabel={t('workspace.onboarding.team.next')}
                hideBack
            />
        </div>
    );
}

/* ---------------------------------------------------------------- 4 · Channel */

function ChannelStep({ channels = [], channelsUrl }: Props) {
    const t = useT();
    const kinds = [
        'messenger',
        'instagram',
        'whatsapp',
        'fb_comments',
        'tiktok',
    ] as const;

    return (
        <div className="mx-auto flex w-full max-w-[720px] flex-col gap-6">
            <div className="flex flex-col gap-2">
                <h1 className="text-h2 text-primary">
                    {t('workspace.onboarding.channel.title')}
                </h1>
                <p className="text-body-lg text-secondary">
                    {t('workspace.onboarding.channel.subtitle')}
                </p>
            </div>
            <div className="flex flex-col gap-3">
                {kinds.map((kind) => {
                    const connected = channels.find((c) => c.type === kind);
                    const soon = kind === 'tiktok';

                    return (
                        <Card
                            key={kind}
                            className="flex-row items-center gap-4 p-4"
                        >
                            <ChannelLogo
                                channel={
                                    kind === 'fb_comments' ? 'facebook' : kind
                                }
                                size={40}
                            />
                            <div className="flex min-w-0 flex-1 flex-col">
                                <span className="text-title text-primary">
                                    {t(
                                        `workspace.onboarding.channel.types.${kind}.name`,
                                    )}
                                </span>
                                <span className="truncate text-body-sm text-secondary">
                                    {connected
                                        ? connected.name
                                        : t(
                                              `workspace.onboarding.channel.types.${kind}.desc`,
                                          )}
                                </span>
                            </div>
                            {connected ? (
                                <Badge
                                    dot
                                    tone={
                                        connected.status === 'active'
                                            ? 'success'
                                            : 'warning'
                                    }
                                >
                                    {connected.status === 'active'
                                        ? t(
                                              'workspace.onboarding.channel.connected',
                                          )
                                        : t(
                                              'workspace.onboarding.channel.needs_reauth',
                                          )}
                                </Badge>
                            ) : soon ? (
                                <Badge>{t('workspace.team.phase2')}</Badge>
                            ) : (
                                <Button asChild variant="secondary" size="sm">
                                    <Link href={channelsUrl}>
                                        {t(
                                            'workspace.onboarding.channel.connect',
                                        )}
                                    </Link>
                                </Button>
                            )}
                        </Card>
                    );
                })}
            </div>
            <p className="flex items-center gap-2 text-caption text-secondary">
                <ShieldCheck className="size-4" aria-hidden />
                {t('workspace.onboarding.channel.official')}
            </p>
            <StepNav
                back={() => go(3)}
                next={() => go(5)}
                nextLabel={
                    channels.length
                        ? t('workspace.onboarding.channel.next')
                        : t('workspace.onboarding.channel.later')
                }
            />
        </div>
    );
}

/* ---------------------------------------------------------------- 5 · Done */

function DoneStep({
    members = [],
    invitations: invites = [],
    channels = [],
    tutorialsUrl,
}: Props) {
    const t = useT();
    const done: Record<string, boolean> = {
        workspace: true,
        team: members.length > 1 || invites.length > 0,
        channel: channels.length > 0,
        ai: false,
        products: false,
    };

    return (
        <div className="mx-auto flex w-full max-w-[640px] flex-col items-center gap-6 text-center">
            <span
                className="flex size-16 items-center justify-center rounded-full bg-success-subtle text-success-text"
                aria-hidden
            >
                <CircleCheck className="size-8" />
            </span>
            <div className="flex flex-col gap-2">
                <h1 className="text-h2 text-primary">
                    {t('workspace.onboarding.done.title')}
                </h1>
                <p className="text-body-lg text-secondary">
                    {t('workspace.onboarding.done.subtitle')}
                </p>
            </div>
            <Card className="flex w-full flex-col p-2 text-start">
                {Object.entries(done).map(([key, ok]) => (
                    <div
                        key={key}
                        className="flex items-center gap-3 px-4 py-3"
                    >
                        {ok ? (
                            <CircleCheck
                                className="size-5 text-success-text"
                                aria-hidden
                            />
                        ) : (
                            <span
                                className="size-5 rounded-full border-2 border-default"
                                aria-hidden
                            />
                        )}
                        <span
                            className={cn(
                                'text-body',
                                ok
                                    ? 'text-secondary line-through'
                                    : 'text-primary',
                            )}
                        >
                            {t(`workspace.onboarding.done.checklist.${key}`)}
                        </span>
                        {key === 'ai' ? (
                            <Bot
                                className="ms-auto size-4 text-accent-text"
                                aria-hidden
                            />
                        ) : null}
                    </div>
                ))}
            </Card>
            <div className="flex flex-wrap justify-center gap-3">
                <Button
                    size="lg"
                    trailingIcon={<ArrowRight />}
                    onClick={() =>
                        router.post(workspaceRoutes.onboarding.complete.url())
                    }
                >
                    {t('workspace.onboarding.done.go')}
                </Button>
                <Button asChild size="lg" variant="secondary">
                    <Link href={tutorialsUrl}>
                        <Eye />
                        {t('workspace.onboarding.done.tutorials')}
                    </Link>
                </Button>
            </div>
        </div>
    );
}

function StepNav({
    back,
    next,
    nextLabel,
    hideBack,
}: {
    back: () => void;
    next: () => void;
    nextLabel: string;
    hideBack?: boolean;
}) {
    const t = useT();

    return (
        <div className="flex items-center justify-between gap-3">
            {hideBack ? (
                <span />
            ) : (
                <Button
                    variant="ghost"
                    leadingIcon={<ArrowLeft />}
                    onClick={back}
                >
                    {t('workspace.onboarding.business.back')}
                </Button>
            )}
            <Button trailingIcon={<ArrowRight />} onClick={next}>
                {nextLabel}
            </Button>
        </div>
    );
}
