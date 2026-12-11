import { Head, useForm } from '@inertiajs/react';
import { Check, Copy } from 'lucide-react';
import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Field } from '@/components/ui/field';
import { IconButton } from '@/components/ui/icon-button';
import { Input } from '@/components/ui/input';
import { SegmentedControl } from '@/components/ui/segmented-control';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { ReadOnlyNotice } from '@/components/workspace/settings/read-only-notice';
import { SettingsPageHeader } from '@/components/workspace/settings/settings-page-header';
import {
    SettingsRow,
    SettingsSection,
} from '@/components/workspace/settings/settings-section';
import type {
    RegionPreferences,
    SettingsAbilities,
    WorkspaceSettings,
} from '@/components/workspace/settings/types';
import { t as translate, useT } from '@/i18n';
import { index as settingsHome, update } from '@/routes/workspace/settings';

type Props = {
    settings: WorkspaceSettings;
    options: { timezones: string[] };
    app_url: string;
    can: SettingsAbilities;
};

/** Workspace — Figma 15 Settings / Workspace 33:36511. */
export default function WorkspaceGeneralSettings({
    settings,
    options,
    app_url,
    can,
}: Props) {
    const t = useT();
    const disabled = !can.manage;
    const [copied, setCopied] = React.useState(false);
    const form = useForm({
        name: settings.name,
        slug: settings.slug,
        default_locale: settings.default_locale,
        timezone: settings.timezone,
        region: { ai_reply_languages: settings.region.ai_reply_languages },
    });
    const errors = form.errors as Record<string, string | undefined>;
    const langs = form.data.region.ai_reply_languages;

    const toggleLang = (
        lang: RegionPreferences['ai_reply_languages'][number],
        on: boolean,
    ) =>
        form.setData('region', {
            ai_reply_languages: on
                ? Array.from(new Set([...langs, lang]))
                : langs.filter((l) => l !== lang),
        });

    function submit(e: React.FormEvent) {
        e.preventDefault();
        form.patch(update.url(), {
            preserveScroll: true,
            onSuccess: () => form.setDefaults(),
        });
    }

    return (
        <form onSubmit={submit} className="flex flex-col gap-6" noValidate>
            <Head title={t('workspace.settings.workspace.title')} />
            <SettingsPageHeader
                title={t('workspace.settings.workspace.title')}
                description={t('workspace.settings.workspace.description')}
                info={t('workspace.settings.workspace.info')}
                actions={
                    can.manage ? (
                        <Button
                            type="submit"
                            loading={form.processing}
                            disabled={!form.isDirty}
                        >
                            {t('workspace.settings.save_changes')}
                        </Button>
                    ) : null
                }
            />
            {disabled ? <ReadOnlyNotice /> : null}

            <SettingsSection title={t('workspace.settings.workspace.general')}>
                <SettingsRow
                    title={t(
                        'workspace.settings.workspace.rows.name_link.title',
                    )}
                    description={t(
                        'workspace.settings.workspace.rows.name_link.desc',
                    )}
                >
                    <Field
                        label={t('workspace.settings.workspace.fields.name')}
                        error={errors.name}
                        required
                    >
                        <Input
                            value={form.data.name}
                            onChange={(e) =>
                                form.setData('name', e.target.value)
                            }
                            disabled={disabled}
                            invalid={!!errors.name}
                            maxLength={80}
                        />
                    </Field>
                    <Field
                        label={t('workspace.settings.workspace.fields.slug')}
                        hint={t(
                            'workspace.settings.workspace.fields.slug_hint',
                        )}
                        error={errors.slug}
                    >
                        <Input
                            prefix={
                                <span className="text-secondary">
                                    {app_url}/
                                </span>
                            }
                            value={form.data.slug}
                            onChange={(e) =>
                                form.setData(
                                    'slug',
                                    e.target.value.toLowerCase(),
                                )
                            }
                            disabled={disabled}
                            invalid={!!errors.slug}
                            maxLength={48}
                            dir="ltr"
                        />
                    </Field>
                </SettingsRow>

                <SettingsRow
                    title={t(
                        'workspace.settings.workspace.rows.language.title',
                    )}
                    description={t(
                        'workspace.settings.workspace.rows.language.desc',
                    )}
                >
                    <SegmentedControl
                        className="self-start"
                        size="sm"
                        label={t(
                            'workspace.settings.workspace.rows.language.title',
                        )}
                        value={form.data.default_locale}
                        onValueChange={(v) =>
                            !disabled && form.setData('default_locale', v)
                        }
                        options={[
                            { value: 'bn', label: 'বাংলা' },
                            { value: 'en', label: 'EN' },
                        ]}
                    />
                    <Checkbox
                        label={t('workspace.settings.workspace.ai_en')}
                        checked={langs.includes('en')}
                        onCheckedChange={(v) => toggleLang('en', v === true)}
                        disabled={disabled}
                    />
                    <Checkbox
                        label={t('workspace.settings.workspace.ai_banglish')}
                        checked={langs.includes('banglish')}
                        onCheckedChange={(v) =>
                            toggleLang('banglish', v === true)
                        }
                        disabled={disabled}
                    />
                    {errors['region.ai_reply_languages'] ? (
                        <p className="text-body-sm text-danger-text">
                            {errors['region.ai_reply_languages']}
                        </p>
                    ) : null}
                </SettingsRow>

                <SettingsRow
                    title={t(
                        'workspace.settings.workspace.rows.timezone.title',
                    )}
                    description={t(
                        'workspace.settings.workspace.rows.timezone.desc',
                    )}
                >
                    <Field
                        label={t(
                            'workspace.settings.workspace.fields.timezone',
                        )}
                        error={errors.timezone}
                    >
                        {(ids) => (
                            <Select
                                value={form.data.timezone}
                                onValueChange={(v) =>
                                    form.setData('timezone', v)
                                }
                                disabled={disabled}
                            >
                                <SelectTrigger {...ids}>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {options.timezones.map((tz) => (
                                        <SelectItem key={tz} value={tz}>
                                            {t(
                                                `workspace.settings.region.timezones.${tz}`,
                                            )}{' '}
                                            · {tz}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        )}
                    </Field>
                </SettingsRow>

                <SettingsRow
                    title={t(
                        'workspace.settings.workspace.rows.currency.title',
                    )}
                    description={t(
                        'workspace.settings.workspace.rows.currency.desc',
                    )}
                >
                    <Field
                        label={t(
                            'workspace.settings.workspace.fields.currency',
                        )}
                        hint={t(
                            'workspace.settings.workspace.fields.currency_hint',
                        )}
                        disabled
                    >
                        <Input
                            value={t(
                                'workspace.settings.workspace.fields.currency_value',
                            )}
                            disabled
                            readOnly
                        />
                    </Field>
                </SettingsRow>

                <SettingsRow
                    title={t(
                        'workspace.settings.workspace.rows.workspace_id.title',
                    )}
                    description={t(
                        'workspace.settings.workspace.rows.workspace_id.desc',
                    )}
                >
                    <div className="flex items-center gap-2">
                        <code className="rounded-md border border-default bg-subtle px-2 py-1 font-mono-id text-body-sm text-primary">
                            {settings.id}
                        </code>
                        <IconButton
                            type="button"
                            size="sm"
                            variant="ghost"
                            label={
                                copied
                                    ? t('workspace.settings.workspace.copied')
                                    : t('workspace.settings.workspace.copy')
                            }
                            onClick={() => {
                                void navigator.clipboard?.writeText(
                                    settings.id,
                                );
                                setCopied(true);
                                window.setTimeout(() => setCopied(false), 1500);
                            }}
                            icon={copied ? <Check /> : <Copy />}
                        />
                    </div>
                </SettingsRow>
            </SettingsSection>
        </form>
    );
}

WorkspaceGeneralSettings.layout = () => ({
    breadcrumbs: [
        {
            label: translate('workspace.settings.breadcrumb'),
            href: settingsHome.url(),
        },
        { label: translate('workspace.settings.workspace.title') },
    ],
    settingsWide: true,
    settingsHideHeader: true,
});
