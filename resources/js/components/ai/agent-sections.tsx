import {
    CheckCircle2,
    Languages,
    Lock,
    Plus,
    ShieldCheck,
    Sparkles,
    Trash2,
    UserRound,
} from 'lucide-react';
import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Field } from '@/components/ui/field';
import { IconButton } from '@/components/ui/icon-button';
import { Input } from '@/components/ui/input';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { SegmentedControl } from '@/components/ui/segmented-control';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { TagInput } from '@/components/ui/tag-input';
import { Textarea } from '@/components/ui/textarea';
import {
    SettingsRow,
    SettingsSection,
} from '@/components/workspace/settings/settings-section';
import { useT } from '@/i18n';
import { cn } from '@/lib/utils';
import type {
    AiRule,
    AiSettings,
    DayKey,
    EscalationLevel,
    Guardrails,
    ModelTier,
    ProvidersPayload,
    ReplyLanguage,
    Tone,
    WorkingHours,
} from './types';

export type SettingsForm = Omit<AiSettings, 'id' | 'avatar_url' | 'updated_at'>;
export type SetField = <K extends keyof SettingsForm>(
    key: K,
    value: SettingsForm[K],
) => void;
type SectionProps = {
    data: SettingsForm;
    set: SetField;
    errors: Record<string, string | undefined>;
    disabled: boolean;
};

const TONES: Tone[] = ['friendly', 'professional', 'warm', 'energetic'];
const LANGS: ReplyLanguage[] = ['auto', 'bn', 'banglish', 'en'];
const DAYS: DayKey[] = ['sat', 'sun', 'mon', 'tue', 'wed', 'thu', 'fri'];

/** Selectable option card (Figma 06 · Persona "reply language" cards). */
function OptionCard({
    selected,
    title,
    description,
    onSelect,
    disabled,
    children,
}: {
    selected: boolean;
    title: React.ReactNode;
    description?: React.ReactNode;
    onSelect: () => void;
    disabled?: boolean;
    children?: React.ReactNode;
}) {
    return (
        <button
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            onClick={onSelect}
            className={cn(
                'flex w-full items-start gap-3 rounded-lg border px-4 py-3 text-start transition-colors outline-none focus-visible:shadow-focus disabled:cursor-not-allowed',
                selected
                    ? 'border-brand bg-brand-subtle'
                    : 'border-default bg-surface hover:bg-hover',
            )}
        >
            <span
                className={cn(
                    'mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border',
                    selected ? 'border-brand' : 'border-strong',
                )}
            >
                {selected ? (
                    <span className="size-2 rounded-full bg-brand" />
                ) : null}
            </span>
            <span className="flex min-w-0 flex-col gap-0.5">
                <span className="text-label-lg text-primary">{title}</span>
                {description ? (
                    <span className="text-body-sm text-secondary">
                        {description}
                    </span>
                ) : null}
                {children}
            </span>
        </button>
    );
}

export function PersonaSection({
    data,
    set,
    errors,
    disabled,
    avatar,
}: SectionProps & { avatar: React.ReactNode }) {
    const t = useT();

    return (
        <SettingsSection>
            <SettingsRow
                title={t('ai.persona.business')}
                description={t('ai.persona.business_desc')}
            >
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field
                        label={t('ai.persona.business_name')}
                        error={errors.business_name}
                        required
                    >
                        <Input
                            value={data.business_name}
                            onChange={(e) =>
                                set('business_name', e.target.value)
                            }
                            disabled={disabled}
                            maxLength={80}
                            invalid={!!errors.business_name}
                        />
                    </Field>
                    <Field
                        label={t('ai.persona.business_type')}
                        error={errors.business_type}
                    >
                        <Input
                            value={data.business_type ?? ''}
                            onChange={(e) =>
                                set('business_type', e.target.value)
                            }
                            placeholder={t(
                                'ai.persona.business_type_placeholder',
                            )}
                            disabled={disabled}
                            maxLength={60}
                        />
                    </Field>
                </div>
                <Field
                    label={t('ai.persona.business_description')}
                    error={errors.business_description}
                >
                    <Textarea
                        value={data.business_description ?? ''}
                        onChange={(e) =>
                            set('business_description', e.target.value)
                        }
                        placeholder={t(
                            'ai.persona.business_description_placeholder',
                        )}
                        disabled={disabled}
                        maxLength={2000}
                        rows={3}
                        autoResize
                    />
                </Field>
            </SettingsRow>

            <SettingsRow
                title={t('ai.persona.identity')}
                description={t('ai.persona.identity_desc')}
            >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
                    {avatar}
                    <Field
                        className="flex-1"
                        label={t('ai.persona.assistant_name')}
                        hint={t('ai.persona.assistant_name_hint', {
                            business: data.business_name,
                        })}
                        error={errors.assistant_name}
                    >
                        <Input
                            value={data.assistant_name ?? ''}
                            onChange={(e) =>
                                set('assistant_name', e.target.value)
                            }
                            disabled={disabled}
                            maxLength={60}
                            invalid={!!errors.assistant_name}
                        />
                    </Field>
                </div>
            </SettingsRow>

            <SettingsRow
                title={t('ai.persona.tone')}
                description={t('ai.persona.tone_desc')}
            >
                <SegmentedControl
                    label={t('ai.persona.tone')}
                    value={data.tone}
                    onValueChange={(v) => !disabled && set('tone', v)}
                    options={TONES.map((v) => ({
                        value: v,
                        label: t(`ai.persona.tones.${v}`),
                    }))}
                    className="w-fit max-w-full"
                />
            </SettingsRow>

            <SettingsRow
                title={t('ai.persona.honorific')}
                description={t('ai.persona.honorific_desc')}
            >
                <RadioGroup
                    value={data.honorific}
                    onValueChange={(v) =>
                        set('honorific', v as SettingsForm['honorific'])
                    }
                    disabled={disabled}
                >
                    <RadioGroupItem
                        value="apni"
                        label={t('ai.persona.honorifics.apni')}
                    />
                    <RadioGroupItem
                        value="tumi"
                        label={t('ai.persona.honorifics.tumi')}
                    />
                </RadioGroup>
            </SettingsRow>

            <SettingsRow
                title={t('ai.persona.language')}
                description={t('ai.persona.language_desc')}
            >
                <div
                    role="radiogroup"
                    aria-label={t('ai.persona.language')}
                    className="flex flex-col gap-3"
                >
                    {LANGS.map((v) => (
                        <OptionCard
                            key={v}
                            selected={data.reply_language === v}
                            onSelect={() => set('reply_language', v)}
                            disabled={disabled}
                            title={t(`ai.persona.languages.${v}.title`)}
                            description={t(`ai.persona.languages.${v}.desc`)}
                        />
                    ))}
                </div>
            </SettingsRow>

            <SettingsRow
                title={t('ai.persona.greeting')}
                description={t('ai.persona.greeting_desc')}
            >
                <Textarea
                    value={data.greeting ?? ''}
                    onChange={(e) => set('greeting', e.target.value)}
                    placeholder={t('ai.persona.greeting_placeholder')}
                    disabled={disabled}
                    maxLength={500}
                    rows={2}
                    autoResize
                />
            </SettingsRow>

            <SettingsRow
                title={t('ai.persona.disclosure')}
                description={t('ai.persona.disclosure_desc')}
            >
                <div className="flex flex-wrap items-center gap-2">
                    <Switch
                        checked={data.disclosure_enabled}
                        onCheckedChange={(v) => set('disclosure_enabled', v)}
                        disabled={disabled}
                        label={t('ai.persona.disclosure_toggle')}
                    />
                    <Badge tone="info" size="sm">
                        {t('ai.persona.disclosure_required')}
                    </Badge>
                </div>
                <Field
                    label={t('ai.persona.disclosure_text')}
                    hint={t('ai.persona.disclosure_hint')}
                    error={errors.disclosure_text}
                    required
                >
                    <Textarea
                        value={data.disclosure_text}
                        onChange={(e) => set('disclosure_text', e.target.value)}
                        disabled={disabled}
                        maxLength={300}
                        showCount
                        rows={3}
                        invalid={!!errors.disclosure_text}
                    />
                </Field>
            </SettingsRow>
        </SettingsSection>
    );
}

/** Live preview card (Figma 06 · Persona & Language, right column). Static sample reply in the chosen register. */
export function PersonaPreview({
    data,
    avatarUrl,
}: {
    data: SettingsForm;
    avatarUrl: string | null;
}) {
    const t = useT();
    const register =
        data.reply_language === 'auto' ? 'banglish' : data.reply_language;
    const name = data.assistant_name || data.business_name;

    return (
        <Card className="flex flex-col gap-4 p-5">
            <div className="flex flex-col gap-1">
                <h2 className="text-h4 text-primary">
                    {t('ai.preview.title')}
                </h2>
                <p className="text-body-sm text-secondary">
                    {t('ai.preview.description')}
                </p>
            </div>
            <div className="flex flex-col gap-3 rounded-lg bg-subtle p-4">
                <div className="max-w-[85%] self-start rounded-lg bg-surface px-3 py-2 text-body text-primary shadow-xs">
                    {t('ai.preview.customer')}
                </div>
                <div className="flex max-w-[90%] flex-col gap-1 self-end">
                    <span className="flex items-center gap-1 self-end text-label-sm text-accent-text">
                        {avatarUrl ? (
                            <img
                                src={avatarUrl}
                                alt=""
                                className="size-4 rounded-full object-cover"
                            />
                        ) : (
                            <Sparkles className="size-3.5" aria-hidden />
                        )}
                        {t('ai.ai_label', { name })}
                    </span>
                    <div className="rounded-lg bg-accent-subtle px-3 py-2 text-body text-primary">
                        {data.disclosure_enabled && data.disclosure_text ? (
                            <p className="mb-2 text-body-sm text-secondary">
                                {data.disclosure_text}
                            </p>
                        ) : null}
                        {t(`ai.preview.reply.${register}`)}
                    </div>
                </div>
            </div>
            <div className="flex flex-col gap-2 rounded-lg border border-default p-4">
                <span className="text-label text-secondary">
                    {t('ai.preview.why')}
                </span>
                <span className="flex items-center gap-2 text-body-sm text-primary">
                    <Languages
                        className="size-4 text-accent-text"
                        aria-hidden
                    />
                    {t('ai.preview.why_language', {
                        detected: t('ai.preview.registers.banglish'),
                        register: t(`ai.preview.registers.${register}`),
                    })}
                </span>
                <span className="flex items-center gap-2 text-body-sm text-primary">
                    <UserRound className="size-4 text-brand-text" aria-hidden />
                    {t('ai.preview.why_honorific', {
                        value: data.honorific === 'apni' ? 'আপনি' : 'তুমি',
                    })}
                </span>
                <span className="flex items-center gap-2 text-body-sm text-primary">
                    <CheckCircle2
                        className="size-4 text-success-text"
                        aria-hidden
                    />
                    {t('ai.preview.why_verified')}
                </span>
            </div>
        </Card>
    );
}

export function InstructionsSection({
    data,
    set,
    errors,
    disabled,
}: SectionProps) {
    const t = useT();
    const rules = data.rules;
    const update = (i: number, patch: Partial<AiRule>) =>
        set(
            'rules',
            rules.map((r, j) => (j === i ? { ...r, ...patch } : r)),
        );

    return (
        <SettingsSection>
            <SettingsRow
                title={t('ai.instructions.custom')}
                description={t('ai.instructions.custom_desc')}
            >
                <Textarea
                    value={data.custom_instructions ?? ''}
                    onChange={(e) => set('custom_instructions', e.target.value)}
                    placeholder={t('ai.instructions.custom_placeholder')}
                    disabled={disabled}
                    maxLength={4000}
                    showCount
                    rows={6}
                />
            </SettingsRow>
            <SettingsRow
                title={t('ai.instructions.rules')}
                description={t('ai.instructions.rules_desc')}
            >
                {rules.length === 0 ? (
                    <p className="text-body-sm text-tertiary">
                        {t('ai.instructions.no_rules')}
                    </p>
                ) : null}
                {rules.map((rule, i) => (
                    <div
                        key={rule.id ?? i}
                        className="flex flex-col gap-3 rounded-lg border border-default p-4"
                    >
                        <div className="flex items-center justify-between gap-2">
                            <Switch
                                size="sm"
                                checked={rule.enabled}
                                onCheckedChange={(v) =>
                                    update(i, { enabled: v })
                                }
                                disabled={disabled}
                                aria-label={t('ai.instructions.rules')}
                            />
                            <IconButton
                                label={t('ai.instructions.remove_rule')}
                                icon={<Trash2 />}
                                size="sm"
                                disabled={disabled}
                                onClick={() =>
                                    set(
                                        'rules',
                                        rules.filter((_, j) => j !== i),
                                    )
                                }
                            />
                        </div>
                        <Field
                            label={t('ai.instructions.rule_when')}
                            error={errors[`rules.${i}.when`]}
                        >
                            <Input
                                value={rule.when}
                                onChange={(e) =>
                                    update(i, { when: e.target.value })
                                }
                                placeholder={t(
                                    'ai.instructions.rule_when_placeholder',
                                )}
                                disabled={disabled}
                                maxLength={300}
                            />
                        </Field>
                        <Field
                            label={t('ai.instructions.rule_then')}
                            error={errors[`rules.${i}.then`]}
                        >
                            <Textarea
                                value={rule.then}
                                onChange={(e) =>
                                    // `then` is the rule's action text from the API, not a Promise.
                                    // oxlint-disable-next-line unicorn/no-thenable
                                    update(i, { then: e.target.value })
                                }
                                placeholder={t(
                                    'ai.instructions.rule_then_placeholder',
                                )}
                                disabled={disabled}
                                maxLength={500}
                                rows={2}
                                autoResize
                            />
                        </Field>
                    </div>
                ))}
                {!disabled && rules.length < 30 ? (
                    <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="w-fit"
                        onClick={() =>
                            set('rules', [
                                ...rules,
                                // oxlint-disable-next-line unicorn/no-thenable
                                { when: '', then: '', enabled: true },
                            ])
                        }
                    >
                        <Plus /> {t('ai.instructions.add_rule')}
                    </Button>
                ) : null}
            </SettingsRow>
        </SettingsSection>
    );
}

export function GuardrailsSection({ data, set, disabled }: SectionProps) {
    const t = useT();
    const g = data.guardrails;
    const setG = (patch: Partial<Guardrails>) =>
        set('guardrails', { ...g, ...patch });
    const strict = ['prices', 'orders', 'human'] as const;

    return (
        <div className="grid gap-6 xl:grid-cols-2">
            <div className="flex flex-col gap-6">
                <div className="flex items-center gap-3">
                    <span className="flex size-9 items-center justify-center rounded-md bg-brand-subtle text-brand-text">
                        <ShieldCheck className="size-5" aria-hidden />
                    </span>
                    <div>
                        <h2 className="text-h4 text-primary">
                            {t('ai.guardrails.title')}
                        </h2>
                        <p className="text-body-sm text-secondary">
                            {t('ai.guardrails.subtitle')}
                        </p>
                    </div>
                </div>
                <SettingsSection
                    title={t('ai.guardrails.strict')}
                    description={t('ai.guardrails.strict_desc')}
                    action={
                        <Badge size="sm" icon={<Lock />}>
                            {t('ai.guardrails.locked')}
                        </Badge>
                    }
                >
                    <div className="flex flex-col gap-3 p-5">
                        {strict.map((k) => (
                            <div
                                key={k}
                                className="flex gap-3 rounded-lg bg-subtle p-4"
                            >
                                <CheckCircle2
                                    className="mt-0.5 size-5 shrink-0 text-success-text"
                                    aria-hidden
                                />
                                <div>
                                    <p className="text-label-lg text-primary">
                                        {t(
                                            `ai.guardrails.strict_rules.${k}.title`,
                                        )}
                                    </p>
                                    <p className="text-body-sm text-secondary">
                                        {t(
                                            `ai.guardrails.strict_rules.${k}.desc`,
                                        )}
                                    </p>
                                </div>
                            </div>
                        ))}
                    </div>
                </SettingsSection>
                <SettingsSection
                    title={t('ai.guardrails.blocked_topics')}
                    description={t('ai.guardrails.blocked_topics_desc')}
                >
                    <div className="flex flex-col gap-4 p-5">
                        <TagInput
                            value={g.blocked_topics}
                            onChange={(v) => setG({ blocked_topics: v })}
                            placeholder={t(
                                'ai.guardrails.blocked_topics_placeholder',
                            )}
                            disabled={disabled}
                            max={20}
                        />
                        <Field
                            label={t('ai.guardrails.allowed_topics')}
                            hint={t('ai.guardrails.allowed_topics_desc')}
                        >
                            <TagInput
                                value={g.allowed_topics}
                                onChange={(v) => setG({ allowed_topics: v })}
                                disabled={disabled}
                                max={20}
                            />
                        </Field>
                        <Field label={t('ai.guardrails.decline_message')}>
                            <Textarea
                                value={g.decline_message ?? ''}
                                onChange={(e) =>
                                    setG({ decline_message: e.target.value })
                                }
                                placeholder={t(
                                    'ai.guardrails.decline_placeholder',
                                )}
                                disabled={disabled}
                                maxLength={300}
                                showCount
                                rows={3}
                            />
                        </Field>
                        <Switch
                            checked={g.hide_prices_in_comments}
                            onCheckedChange={(v) =>
                                setG({ hide_prices_in_comments: v })
                            }
                            disabled={disabled}
                            label={t('ai.guardrails.hide_prices')}
                            description={t('ai.guardrails.hide_prices_desc')}
                        />
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Field label={t('ai.guardrails.max_discount')}>
                                <Input
                                    type="number"
                                    min={0}
                                    max={50}
                                    value={g.max_discount_percent}
                                    onChange={(e) =>
                                        setG({
                                            max_discount_percent:
                                                Number(e.target.value) || 0,
                                        })
                                    }
                                    disabled={disabled}
                                />
                            </Field>
                            <Field
                                label={t('ai.guardrails.approval_above')}
                                hint={t('ai.guardrails.approval_above_hint')}
                            >
                                <Input
                                    type="number"
                                    min={0}
                                    value={
                                        g.human_approval_above_minor === null
                                            ? ''
                                            : g.human_approval_above_minor / 100
                                    }
                                    onChange={(e) =>
                                        setG({
                                            human_approval_above_minor:
                                                e.target.value === ''
                                                    ? null
                                                    : Math.round(
                                                          Number(
                                                              e.target.value,
                                                          ) * 100,
                                                      ),
                                        })
                                    }
                                    disabled={disabled}
                                />
                            </Field>
                        </div>
                    </div>
                </SettingsSection>
                <SettingsSection
                    title={t('ai.guardrails.confidence')}
                    description={t('ai.guardrails.confidence_desc')}
                >
                    <div className="p-5">
                        <RadioGroup
                            value={g.escalation}
                            onValueChange={(v) =>
                                setG({ escalation: v as EscalationLevel })
                            }
                            disabled={disabled}
                        >
                            {(
                                ['cautious', 'balanced', 'autonomous'] as const
                            ).map((v) => (
                                <RadioGroupItem
                                    key={v}
                                    value={v}
                                    label={t(`ai.guardrails.escalation.${v}`)}
                                />
                            ))}
                        </RadioGroup>
                    </div>
                </SettingsSection>
            </div>

            <div className="flex flex-col gap-6">
                <div className="flex items-center gap-3">
                    <span className="flex size-9 items-center justify-center rounded-md bg-accent-subtle text-accent-text">
                        <UserRound className="size-5" aria-hidden />
                    </span>
                    <div>
                        <h2 className="text-h4 text-primary">
                            {t('ai.guardrails.handoff')}
                        </h2>
                        <p className="text-body-sm text-secondary">
                            {t('ai.guardrails.handoff_subtitle')}
                        </p>
                    </div>
                </div>
                <SettingsSection
                    title={t('ai.guardrails.when')}
                    description={t('ai.guardrails.when_desc')}
                >
                    <div className="flex flex-col gap-3 p-5">
                        <Checkbox
                            checked
                            disabled
                            label={t('ai.guardrails.when_explicit')}
                        />
                        <Checkbox
                            checked={g.handoff_on_low_confidence}
                            onCheckedChange={(v) =>
                                setG({ handoff_on_low_confidence: v === true })
                            }
                            disabled={disabled}
                            label={t('ai.guardrails.when_low_confidence')}
                        />
                        <Checkbox
                            checked={g.handoff_on_complaint}
                            onCheckedChange={(v) =>
                                setG({ handoff_on_complaint: v === true })
                            }
                            disabled={disabled}
                            label={t('ai.guardrails.when_complaint')}
                        />
                        <Checkbox
                            checked={g.handoff_on_angry}
                            onCheckedChange={(v) =>
                                setG({ handoff_on_angry: v === true })
                            }
                            disabled={disabled}
                            label={t('ai.guardrails.when_angry')}
                        />
                        <Field label={t('ai.guardrails.handoff_keywords')}>
                            <TagInput
                                value={g.handoff_keywords}
                                onChange={(v) => setG({ handoff_keywords: v })}
                                placeholder={t(
                                    'ai.guardrails.handoff_keywords_placeholder',
                                )}
                                disabled={disabled}
                                max={30}
                            />
                        </Field>
                    </div>
                </SettingsSection>
                <SettingsSection
                    title={t('ai.guardrails.auto_return')}
                    description={t('ai.guardrails.auto_return_desc')}
                    action={
                        <Switch
                            checked={g.auto_return_minutes !== null}
                            onCheckedChange={(v) =>
                                setG({ auto_return_minutes: v ? 30 : null })
                            }
                            disabled={disabled}
                            aria-label={t('ai.guardrails.auto_return')}
                        />
                    }
                >
                    {g.auto_return_minutes !== null ? (
                        <div className="p-5">
                            <Field label={t('ai.guardrails.auto_return_after')}>
                                <Input
                                    type="number"
                                    min={1}
                                    max={1440}
                                    value={g.auto_return_minutes}
                                    onChange={(e) =>
                                        setG({
                                            auto_return_minutes: Math.max(
                                                1,
                                                Number(e.target.value) || 1,
                                            ),
                                        })
                                    }
                                    disabled={disabled}
                                />
                            </Field>
                        </div>
                    ) : null}
                </SettingsSection>
            </div>
        </div>
    );
}

export function ModelSection({
    data,
    set,
    errors,
    disabled,
    providers,
}: SectionProps & { providers: ProvidersPayload }) {
    const t = useT();
    const defaultLabel = providers.default
        ? t(`ai.providers.${providers.default}`)
        : null;

    return (
        <SettingsSection>
            <SettingsRow
                title={t('ai.model.provider')}
                description={t('ai.model.provider_desc')}
            >
                <div
                    role="radiogroup"
                    aria-label={t('ai.model.provider')}
                    className="grid gap-3 sm:grid-cols-2"
                >
                    <OptionCard
                        selected={data.provider === null}
                        onSelect={() => set('provider', null)}
                        disabled={disabled}
                        title={t('ai.model.platform_default')}
                        description={
                            defaultLabel
                                ? t('ai.model.platform_default_desc', {
                                      provider: defaultLabel,
                                  })
                                : t('ai.model.no_default')
                        }
                    />
                    {providers.providers.map((p) => (
                        <OptionCard
                            key={p.value}
                            selected={data.provider === p.value}
                            onSelect={() => set('provider', p.value)}
                            disabled={disabled || !p.configured}
                            title={t(`ai.providers.${p.value}`)}
                            description={
                                p.configured
                                    ? p.models[data.model_tier]
                                    : t('ai.model.not_configured')
                            }
                        />
                    ))}
                </div>
                {errors.provider ? (
                    <p className="text-body-sm text-danger-text">
                        {errors.provider}
                    </p>
                ) : null}
            </SettingsRow>
            <SettingsRow
                title={t('ai.model.tier')}
                description={t('ai.model.tier_desc')}
            >
                <div
                    role="radiogroup"
                    aria-label={t('ai.model.tier')}
                    className="grid gap-3 sm:grid-cols-3"
                >
                    {(['small', 'standard', 'pro'] as ModelTier[]).map((v) => (
                        <OptionCard
                            key={v}
                            selected={data.model_tier === v}
                            onSelect={() => set('model_tier', v)}
                            disabled={disabled}
                            title={t(`ai.model.tiers.${v}.title`)}
                            description={t(`ai.model.tiers.${v}.desc`)}
                        />
                    ))}
                </div>
            </SettingsRow>
            <SettingsRow
                inline
                title={t('ai.model.voice')}
                description={t('ai.model.voice_desc')}
            >
                <Switch
                    checked={data.voice_notes_enabled}
                    onCheckedChange={(v) => set('voice_notes_enabled', v)}
                    disabled={disabled}
                    aria-label={t('ai.model.voice')}
                />
            </SettingsRow>
            <SettingsRow
                inline
                title={t('ai.model.comments')}
                description={t('ai.model.comments_desc')}
            >
                <Switch
                    checked={data.comments_enabled}
                    onCheckedChange={(v) => set('comments_enabled', v)}
                    disabled={disabled}
                    aria-label={t('ai.model.comments')}
                />
            </SettingsRow>
        </SettingsSection>
    );
}

export type ChannelRow = {
    id: string;
    type: string;
    name: string;
    ai_enabled: boolean;
};

export function HoursSection({
    data,
    set,
    disabled,
    channels,
    onToggleChannel,
}: SectionProps & {
    channels: ChannelRow[];
    onToggleChannel: (c: ChannelRow, on: boolean) => void;
}) {
    const t = useT();
    const h = data.working_hours;
    const setH = (patch: Partial<WorkingHours>) =>
        set('working_hours', { ...h, ...patch });
    const setDay = (d: DayKey, patch: Partial<WorkingHours['days'][DayKey]>) =>
        setH({ days: { ...h.days, [d]: { ...h.days[d], ...patch } } });

    return (
        <div className="flex flex-col gap-6">
            <SettingsSection
                title={t('ai.channels.title')}
                description={t('ai.channels.desc')}
            >
                {(['messenger', 'instagram', 'whatsapp'] as const).map((c) => (
                    <SettingsRow
                        key={c}
                        inline
                        title={t(`ai.channels.types.${c}`)}
                    >
                        <Switch
                            checked={data.channels[c]}
                            onCheckedChange={(v) =>
                                set('channels', { ...data.channels, [c]: v })
                            }
                            disabled={disabled}
                            aria-label={t(`ai.channels.types.${c}`)}
                            tone="ai"
                        />
                    </SettingsRow>
                ))}
                <SettingsRow title={t('ai.channels.accounts')}>
                    {channels.length === 0 ? (
                        <p className="text-body-sm text-tertiary">
                            {t('ai.channels.none')}
                        </p>
                    ) : null}
                    {channels.map((c) => (
                        <div
                            key={c.id}
                            className="flex items-center justify-between gap-4"
                        >
                            <span className="min-w-0 truncate text-body text-primary">
                                {c.name}{' '}
                                <span className="text-body-sm text-tertiary">
                                    · {t(`ai.channels.types.${c.type}`)}
                                </span>
                            </span>
                            <Switch
                                size="sm"
                                checked={c.ai_enabled}
                                onCheckedChange={(v) => onToggleChannel(c, v)}
                                disabled={disabled}
                                aria-label={c.name}
                                tone="ai"
                            />
                        </div>
                    ))}
                </SettingsRow>
            </SettingsSection>

            <SettingsSection
                title={t('ai.hours.title')}
                description={t('ai.hours.desc')}
                action={
                    <Switch
                        checked={h.enabled}
                        onCheckedChange={(v) => setH({ enabled: v })}
                        disabled={disabled}
                        aria-label={t('ai.hours.enabled')}
                    />
                }
            >
                {h.enabled ? (
                    <>
                        {DAYS.map((d) => (
                            <div
                                key={d}
                                className="flex flex-wrap items-center gap-3 px-5 py-3 sm:px-6"
                            >
                                <span className="w-28 text-label-lg text-primary">
                                    {t(`ai.hours.days.${d}`)}
                                </span>
                                <Switch
                                    size="sm"
                                    checked={h.days[d].open}
                                    onCheckedChange={(v) =>
                                        setDay(d, { open: v })
                                    }
                                    disabled={disabled}
                                    label={
                                        h.days[d].open
                                            ? t('ai.hours.open')
                                            : t('ai.hours.closed')
                                    }
                                />
                                {h.days[d].open ? (
                                    <div className="flex items-center gap-2">
                                        <Input
                                            type="time"
                                            aria-label={t('ai.hours.from')}
                                            value={h.days[d].start}
                                            onChange={(e) =>
                                                setDay(d, {
                                                    start: e.target.value,
                                                })
                                            }
                                            disabled={disabled}
                                            className="w-32"
                                        />
                                        <span className="text-tertiary">–</span>
                                        <Input
                                            type="time"
                                            aria-label={t('ai.hours.to')}
                                            value={h.days[d].end}
                                            onChange={(e) =>
                                                setDay(d, {
                                                    end: e.target.value,
                                                })
                                            }
                                            disabled={disabled}
                                            className="w-32"
                                        />
                                    </div>
                                ) : null}
                            </div>
                        ))}
                        <SettingsRow title={t('ai.hours.away_mode')}>
                            <Select
                                value={h.away_mode}
                                onValueChange={(v) =>
                                    setH({
                                        away_mode:
                                            v as WorkingHours['away_mode'],
                                    })
                                }
                                disabled={disabled}
                            >
                                <SelectTrigger
                                    aria-label={t('ai.hours.away_mode')}
                                >
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="ai_continues">
                                        {t('ai.hours.away_modes.ai_continues')}
                                    </SelectItem>
                                    <SelectItem value="away_message">
                                        {t('ai.hours.away_modes.away_message')}
                                    </SelectItem>
                                </SelectContent>
                            </Select>
                            {h.away_mode === 'away_message' ? (
                                <Field label={t('ai.hours.away_message')}>
                                    <Textarea
                                        value={h.away_message ?? ''}
                                        onChange={(e) =>
                                            setH({
                                                away_message: e.target.value,
                                            })
                                        }
                                        placeholder={t(
                                            'ai.hours.away_placeholder',
                                        )}
                                        disabled={disabled}
                                        maxLength={500}
                                        rows={2}
                                    />
                                </Field>
                            ) : null}
                        </SettingsRow>
                    </>
                ) : null}
            </SettingsSection>
        </div>
    );
}
