import { Head, useForm } from '@inertiajs/react';
import { ImageUp, Sparkles } from 'lucide-react';
import * as React from 'react';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { DISTRICTS } from '@/components/workspace/settings/districts';
import { ReadOnlyNotice } from '@/components/workspace/settings/read-only-notice';
import { SettingsPageHeader } from '@/components/workspace/settings/settings-page-header';
import {
    SettingsRow,
    SettingsSection,
} from '@/components/workspace/settings/settings-section';
import type {
    SettingsAbilities,
    WorkspaceProfile,
    WorkspaceSettings,
} from '@/components/workspace/settings/types';
import { t as translate, useLocale, useT } from '@/i18n';
import { index as settingsHome, update } from '@/routes/workspace/settings';

type Props = {
    settings: WorkspaceSettings;
    options: { business_types: string[] };
    can: SettingsAbilities;
};

type FormData = {
    name: string;
    business_type: string;
    phone: string;
    profile: WorkspaceProfile;
    logo: File | null;
    remove_logo: boolean;
};

/** Business profile — Figma 15 Settings / Business profile 33:25353. */
export default function BusinessSettings({ settings, options, can }: Props) {
    const t = useT();
    const locale = useLocale();
    const initial = React.useMemo<FormData>(
        () => ({
            name: settings.name,
            business_type: settings.business_type ?? '',
            phone: settings.phone ?? '',
            profile: { ...settings.profile },
            logo: null,
            remove_logo: false,
        }),
        [settings],
    );
    const form = useForm<FormData>(initial);
    const fileRef = React.useRef<HTMLInputElement>(null);
    const [logoPreview, setLogoPreview] = React.useState<string | null>(
        settings.logo_url,
    );
    const disabled = !can.manage;
    const errors = form.errors as Record<string, string | undefined>;

    React.useEffect(
        () => setLogoPreview(settings.logo_url),
        [settings.logo_url],
    );

    const setProfile = (key: keyof WorkspaceProfile, value: string) =>
        form.setData('profile', { ...form.data.profile, [key]: value });

    function submit(e?: React.FormEvent) {
        e?.preventDefault();
        form.transform((data) => ({
            ...data,
            _method: 'patch',
            business_type: data.business_type || null,
            logo: data.logo ?? undefined,
        }));
        form.post(update.url(), {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () =>
                form.setDefaults({
                    ...form.data,
                    logo: null,
                    remove_logo: false,
                }),
        });
    }

    function onLogo(file: File | undefined) {
        if (!file) {
            return;
        }

        form.setData((d) => ({ ...d, logo: file, remove_logo: false }));
        setLogoPreview(URL.createObjectURL(file));
    }

    const district = DISTRICTS.find(
        (d) => d.code === form.data.profile.district,
    );
    const missing = t('workspace.settings.business.preview_missing');
    const address = [
        form.data.profile.address,
        district ? district[locale === 'en' ? 'en' : 'bn'] : null,
    ]
        .filter(Boolean)
        .join(', ');

    return (
        <form onSubmit={submit} className="flex flex-col gap-6" noValidate>
            <Head title={t('workspace.settings.business.title')} />

            <SettingsPageHeader
                title={t('workspace.settings.business.title')}
                description={t('workspace.settings.business.description')}
                info={t('workspace.settings.business.info')}
                actions={
                    can.manage ? (
                        <>
                            <Button
                                type="button"
                                variant="secondary"
                                disabled={!form.isDirty || form.processing}
                                onClick={() => {
                                    form.reset();
                                    setLogoPreview(settings.logo_url);
                                }}
                            >
                                {t('workspace.settings.cancel')}
                            </Button>
                            <Button
                                type="submit"
                                loading={form.processing}
                                disabled={!form.isDirty}
                            >
                                {t('workspace.settings.save_changes')}
                            </Button>
                        </>
                    ) : null
                }
            />

            {disabled ? <ReadOnlyNotice /> : null}

            <section className="flex flex-col gap-4 rounded-lg border border-default bg-accent-subtle p-5">
                <div className="flex items-center justify-between gap-3">
                    <h2 className="flex items-center gap-2 text-title text-accent-text">
                        <Sparkles className="size-4" aria-hidden />
                        {t('workspace.settings.business.preview_title')}
                    </h2>
                    <span className="text-label-sm text-accent-text">
                        {t('workspace.settings.business.preview_live')}
                    </span>
                </div>
                <div className="flex flex-col gap-3 rounded-md bg-surface p-4">
                    <p className="max-w-[420px] self-start rounded-lg border border-default bg-surface px-3 py-2 text-body-sm text-primary">
                        {t('workspace.settings.business.preview_question')}
                    </p>
                    <p className="max-w-[460px] self-end rounded-lg bg-accent-subtle px-3 py-2 text-body-sm text-primary">
                        {t('workspace.settings.business.preview_answer', {
                            name: form.data.name || missing,
                            address: address || missing,
                            phone: form.data.phone || missing,
                        })}
                    </p>
                </div>
                <p className="text-caption text-secondary">
                    {t('workspace.settings.business.preview_note')}
                </p>
            </section>

            <SettingsSection
                title={t('workspace.settings.business.section_identity')}
            >
                <SettingsRow
                    title={t(
                        'workspace.settings.business.rows.name_logo.title',
                    )}
                    description={t(
                        'workspace.settings.business.rows.name_logo.desc',
                    )}
                >
                    <Field
                        label={t('workspace.settings.business.fields.name')}
                        error={errors.name}
                        required
                    >
                        <Input
                            value={form.data.name}
                            onChange={(e) =>
                                form.setData('name', e.target.value)
                            }
                            disabled={disabled}
                            maxLength={80}
                            invalid={!!errors.name}
                        />
                    </Field>
                    <div className="flex flex-wrap items-center gap-3">
                        <Avatar
                            name={form.data.name}
                            src={
                                form.data.remove_logo
                                    ? undefined
                                    : (logoPreview ?? undefined)
                            }
                            size="xl"
                            shape="square"
                        />
                        <input
                            ref={fileRef}
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="sr-only"
                            aria-label={t(
                                'workspace.settings.business.fields.logo_upload',
                            )}
                            onChange={(e) => onLogo(e.target.files?.[0])}
                            disabled={disabled}
                        />
                        <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            leadingIcon={<ImageUp />}
                            onClick={() => fileRef.current?.click()}
                            disabled={disabled}
                        >
                            {logoPreview && !form.data.remove_logo
                                ? t(
                                      'workspace.settings.business.fields.logo_change',
                                  )
                                : t(
                                      'workspace.settings.business.fields.logo_upload',
                                  )}
                        </Button>
                        {logoPreview && !form.data.remove_logo ? (
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                disabled={disabled}
                                onClick={() => {
                                    form.setData((d) => ({
                                        ...d,
                                        logo: null,
                                        remove_logo: true,
                                    }));
                                    setLogoPreview(null);
                                }}
                            >
                                {t(
                                    'workspace.settings.business.fields.logo_remove',
                                )}
                            </Button>
                        ) : null}
                    </div>
                    {errors.logo ? (
                        <p className="text-body-sm text-danger-text">
                            {errors.logo}
                        </p>
                    ) : null}
                </SettingsRow>

                <SettingsRow
                    title={t('workspace.settings.business.rows.category.title')}
                    description={t(
                        'workspace.settings.business.rows.category.desc',
                    )}
                >
                    <Field
                        label={t('workspace.settings.business.fields.category')}
                        error={errors.business_type}
                    >
                        {(ids) => (
                            <Select
                                value={form.data.business_type || undefined}
                                onValueChange={(v) =>
                                    form.setData('business_type', v)
                                }
                                disabled={disabled}
                            >
                                <SelectTrigger {...ids}>
                                    <SelectValue
                                        placeholder={t(
                                            'workspace.settings.business.fields.category_placeholder',
                                        )}
                                    />
                                </SelectTrigger>
                                <SelectContent>
                                    {options.business_types.map((type) => (
                                        <SelectItem key={type} value={type}>
                                            {t(
                                                `workspace.settings.business.business_types.${type}`,
                                            )}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        )}
                    </Field>
                    <Field
                        label={t(
                            'workspace.settings.business.fields.facebook_page',
                        )}
                        error={errors['profile.facebook_page']}
                    >
                        <Input
                            value={form.data.profile.facebook_page ?? ''}
                            onChange={(e) =>
                                setProfile('facebook_page', e.target.value)
                            }
                            placeholder="facebook.com/yourpage"
                            disabled={disabled}
                        />
                    </Field>
                </SettingsRow>

                <SettingsRow
                    title={t('workspace.settings.business.rows.contact.title')}
                    description={t(
                        'workspace.settings.business.rows.contact.desc',
                    )}
                >
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field
                            label={t(
                                'workspace.settings.business.fields.phone',
                            )}
                            error={errors.phone}
                        >
                            <Input
                                type="tel"
                                inputMode="tel"
                                value={form.data.phone}
                                onChange={(e) =>
                                    form.setData('phone', e.target.value)
                                }
                                placeholder="+880 1711-000000"
                                disabled={disabled}
                                invalid={!!errors.phone}
                            />
                        </Field>
                        <Field
                            label={t(
                                'workspace.settings.business.fields.whatsapp',
                            )}
                            error={errors['profile.whatsapp']}
                        >
                            <Input
                                type="tel"
                                inputMode="tel"
                                value={form.data.profile.whatsapp ?? ''}
                                onChange={(e) =>
                                    setProfile('whatsapp', e.target.value)
                                }
                                placeholder="+880 1911-000000"
                                disabled={disabled}
                                invalid={!!errors['profile.whatsapp']}
                            />
                        </Field>
                    </div>
                    <Field
                        label={t('workspace.settings.business.fields.email')}
                        error={errors['profile.email']}
                    >
                        <Input
                            type="email"
                            value={form.data.profile.email ?? ''}
                            onChange={(e) =>
                                setProfile('email', e.target.value)
                            }
                            placeholder="hello@yourshop.com.bd"
                            disabled={disabled}
                            invalid={!!errors['profile.email']}
                        />
                    </Field>
                </SettingsRow>

                <SettingsRow
                    title={t('workspace.settings.business.rows.address.title')}
                    description={t(
                        'workspace.settings.business.rows.address.desc',
                    )}
                >
                    <Field
                        label={t('workspace.settings.business.fields.address')}
                        error={errors['profile.address']}
                    >
                        <Textarea
                            value={form.data.profile.address ?? ''}
                            onChange={(e) =>
                                setProfile('address', e.target.value)
                            }
                            rows={3}
                            maxLength={500}
                            showCount
                            disabled={disabled}
                        />
                    </Field>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field
                            label={t(
                                'workspace.settings.business.fields.district',
                            )}
                            error={errors['profile.district']}
                        >
                            {(ids) => (
                                <Select
                                    value={
                                        form.data.profile.district ?? undefined
                                    }
                                    onValueChange={(v) =>
                                        setProfile('district', v)
                                    }
                                    disabled={disabled}
                                >
                                    <SelectTrigger {...ids}>
                                        <SelectValue
                                            placeholder={t(
                                                'workspace.settings.business.fields.district_placeholder',
                                            )}
                                        />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {[...DISTRICTS]
                                            .sort((a, b) =>
                                                a[
                                                    locale === 'en'
                                                        ? 'en'
                                                        : 'bn'
                                                ].localeCompare(
                                                    b[
                                                        locale === 'en'
                                                            ? 'en'
                                                            : 'bn'
                                                    ],
                                                    locale,
                                                ),
                                            )
                                            .map((d) => (
                                                <SelectItem
                                                    key={d.code}
                                                    value={d.code}
                                                >
                                                    {locale === 'en'
                                                        ? d.en
                                                        : d.bn}
                                                </SelectItem>
                                            ))}
                                    </SelectContent>
                                </Select>
                            )}
                        </Field>
                        <Field
                            label={t(
                                'workspace.settings.business.fields.postcode',
                            )}
                            error={errors['profile.postcode']}
                        >
                            <Input
                                inputMode="numeric"
                                maxLength={4}
                                value={form.data.profile.postcode ?? ''}
                                onChange={(e) =>
                                    setProfile('postcode', e.target.value)
                                }
                                placeholder="1205"
                                disabled={disabled}
                                invalid={!!errors['profile.postcode']}
                            />
                        </Field>
                    </div>
                </SettingsRow>

                <SettingsRow
                    title={t(
                        'workspace.settings.business.rows.registration.title',
                    )}
                    description={t(
                        'workspace.settings.business.rows.registration.desc',
                    )}
                >
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field
                            label={t('workspace.settings.business.fields.dbid')}
                            hint={t(
                                'workspace.settings.business.fields.dbid_hint',
                            )}
                            error={errors['profile.dbid']}
                        >
                            <Input
                                value={form.data.profile.dbid ?? ''}
                                onChange={(e) =>
                                    setProfile('dbid', e.target.value)
                                }
                                placeholder="DBID-000000000"
                                disabled={disabled}
                            />
                        </Field>
                        <Field
                            label={t(
                                'workspace.settings.business.fields.trade_license',
                            )}
                            error={errors['profile.trade_license']}
                        >
                            <Input
                                value={form.data.profile.trade_license ?? ''}
                                onChange={(e) =>
                                    setProfile('trade_license', e.target.value)
                                }
                                placeholder="TRAD/DNCC/000000/2026"
                                disabled={disabled}
                            />
                        </Field>
                    </div>
                    <Field
                        label={t('workspace.settings.business.fields.bin')}
                        hint={t('workspace.settings.business.fields.bin_hint')}
                        error={errors['profile.bin']}
                    >
                        <Input
                            value={form.data.profile.bin ?? ''}
                            onChange={(e) => setProfile('bin', e.target.value)}
                            placeholder="000000000-0000"
                            disabled={disabled}
                        />
                    </Field>
                </SettingsRow>
            </SettingsSection>
        </form>
    );
}

BusinessSettings.layout = () => ({
    breadcrumbs: [
        {
            label: translate('workspace.settings.breadcrumb'),
            href: settingsHome.url(),
        },
        { label: translate('workspace.settings.business.title') },
    ],
    settingsWide: true,
    settingsHideHeader: true,
});
