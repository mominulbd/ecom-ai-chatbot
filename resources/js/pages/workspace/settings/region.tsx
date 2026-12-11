import { Head, Link, useForm } from '@inertiajs/react';
import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { SegmentedControl } from '@/components/ui/segmented-control';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { ReadOnlyNotice } from '@/components/workspace/settings/read-only-notice';
import {
    SettingsRow,
    SettingsSection,
} from '@/components/workspace/settings/settings-section';
import type {
    RegionPreferences,
    SettingsAbilities,
    WorkspaceSettings,
} from '@/components/workspace/settings/types';
import { PageHeader } from '@/components/ui/page-header';
import { t as translate, useT } from '@/i18n';
import type { Locale } from '@/i18n';
import { BN_MONTHS, EN_MONTHS, formatBDT, localizeDigits } from '@/lib/format';
import { index as settingsHome, update } from '@/routes/workspace/settings';

type Props = {
    settings: WorkspaceSettings;
    options: {
        timezones: string[];
        date_formats: RegionPreferences['date_format'][];
        week_starts: RegionPreferences['week_start'][];
        weekends: RegionPreferences['weekend'][];
    };
    can: SettingsAbilities;
};

type FormData = {
    default_locale: 'bn' | 'en';
    timezone: string;
    region: RegionPreferences;
};

const AI_LANGS = ['bn', 'banglish', 'en'] as const;

/** Language & region — Figma 15 Settings / Language & region 87:10595. */
export default function RegionSettings({ settings, options, can }: Props) {
    const t = useT();
    const disabled = !can.manage;
    const form = useForm<FormData>({
        default_locale: settings.default_locale,
        timezone: settings.timezone,
        region: { ...settings.region },
    });
    const errors = form.errors as Record<string, string | undefined>;
    const region = form.data.region;
    const setRegion = <K extends keyof RegionPreferences>(
        key: K,
        value: RegionPreferences[K],
    ) => !disabled && form.setData('region', { ...region, [key]: value });

    function submit(e: React.FormEvent) {
        e.preventDefault();
        form.patch(update.url(), {
            preserveScroll: true,
            onSuccess: () => form.setDefaults(),
        });
    }

    const digitLocale: Locale =
        region.digits === 'auto'
            ? form.data.default_locale
            : region.digits === 'bn'
              ? 'bn'
              : 'en';

    return (
        <form onSubmit={submit} className="flex flex-col gap-6" noValidate>
            <Head title={t('workspace.settings.region.title')} />
            <PageHeader
                title={t('workspace.settings.region.title')}
                description={t('workspace.settings.region.description')}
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

            <div className="flex flex-col gap-6 xl:flex-row xl:items-start">
                <div className="flex min-w-0 flex-1 flex-col gap-4">
                    <SettingsSection
                        title={t('workspace.settings.region.dashboard.title')}
                        description={t(
                            'workspace.settings.region.dashboard.desc',
                        )}
                    >
                        <SettingsRow
                            inline
                            title={t(
                                'workspace.settings.region.language.title',
                            )}
                            description={t(
                                'workspace.settings.region.language.desc',
                            )}
                        >
                            <SegmentedControl
                                size="sm"
                                label={t(
                                    'workspace.settings.region.language.title',
                                )}
                                value={form.data.default_locale}
                                onValueChange={(v) =>
                                    !disabled &&
                                    form.setData('default_locale', v)
                                }
                                options={[
                                    { value: 'bn', label: 'বাংলা' },
                                    { value: 'en', label: 'English' },
                                ]}
                            />
                        </SettingsRow>
                        <SettingsRow
                            inline
                            title={t('workspace.settings.region.digits.title')}
                            description={t(
                                'workspace.settings.region.digits.desc',
                            )}
                        >
                            <SegmentedControl
                                size="sm"
                                label={t(
                                    'workspace.settings.region.digits.title',
                                )}
                                value={region.digits}
                                onValueChange={(v) => setRegion('digits', v)}
                                options={[
                                    {
                                        value: 'auto',
                                        label: t(
                                            'workspace.settings.region.digits.auto',
                                        ),
                                    },
                                    {
                                        value: 'bn',
                                        label: t(
                                            'workspace.settings.region.digits.bn',
                                        ),
                                    },
                                    {
                                        value: 'latin',
                                        label: t(
                                            'workspace.settings.region.digits.latin',
                                        ),
                                    },
                                ]}
                            />
                        </SettingsRow>
                        <SettingsRow
                            inline
                            title={t(
                                'workspace.settings.region.time_format.title',
                            )}
                        >
                            <SegmentedControl
                                size="sm"
                                label={t(
                                    'workspace.settings.region.time_format.title',
                                )}
                                value={region.time_format}
                                onValueChange={(v) =>
                                    setRegion('time_format', v)
                                }
                                options={[
                                    {
                                        value: '12h',
                                        label: t(
                                            'workspace.settings.region.time_format.12h',
                                        ),
                                    },
                                    {
                                        value: '24h',
                                        label: t(
                                            'workspace.settings.region.time_format.24h',
                                        ),
                                    },
                                ]}
                            />
                        </SettingsRow>
                        <SettingsRow
                            inline
                            title={t(
                                'workspace.settings.region.date_format.title',
                            )}
                        >
                            <RegionSelect
                                label={t(
                                    'workspace.settings.region.date_format.title',
                                )}
                                value={region.date_format}
                                onChange={(v) =>
                                    setRegion(
                                        'date_format',
                                        v as RegionPreferences['date_format'],
                                    )
                                }
                                disabled={disabled}
                                items={options.date_formats.map((f) => ({
                                    value: f,
                                    label: t(
                                        `workspace.settings.region.date_formats.${f}`,
                                    ),
                                }))}
                            />
                        </SettingsRow>
                    </SettingsSection>

                    <SettingsSection
                        title={t(
                            'workspace.settings.region.region_money.title',
                        )}
                        description={t(
                            'workspace.settings.region.region_money.desc',
                        )}
                    >
                        <SettingsRow
                            inline
                            title={t(
                                'workspace.settings.region.timezone.title',
                            )}
                        >
                            <RegionSelect
                                label={t(
                                    'workspace.settings.region.timezone.title',
                                )}
                                value={form.data.timezone}
                                onChange={(v) => form.setData('timezone', v)}
                                disabled={disabled}
                                items={options.timezones.map((tz) => ({
                                    value: tz,
                                    label: t(
                                        `workspace.settings.region.timezones.${tz}`,
                                    ),
                                }))}
                            />
                        </SettingsRow>
                        <SettingsRow
                            inline
                            title={t(
                                'workspace.settings.region.currency.title',
                            )}
                            description={t(
                                'workspace.settings.region.currency.desc',
                            )}
                        >
                            <RegionSelect
                                className="sm:w-[220px]"
                                label={t(
                                    'workspace.settings.region.currency.title',
                                )}
                                value={region.currency_display}
                                onChange={(v) =>
                                    setRegion(
                                        'currency_display',
                                        v as RegionPreferences['currency_display'],
                                    )
                                }
                                disabled={disabled}
                                items={[
                                    {
                                        value: 'symbol',
                                        label: t(
                                            'workspace.settings.region.currency.symbol',
                                        ),
                                    },
                                    {
                                        value: 'code',
                                        label: t(
                                            'workspace.settings.region.currency.code',
                                        ),
                                    },
                                ]}
                            />
                        </SettingsRow>
                        <SettingsRow
                            inline
                            title={t(
                                'workspace.settings.region.week_start.title',
                            )}
                            description={t(
                                'workspace.settings.region.week_start.desc',
                            )}
                        >
                            <SegmentedControl
                                size="sm"
                                label={t(
                                    'workspace.settings.region.week_start.title',
                                )}
                                value={region.week_start}
                                onValueChange={(v) =>
                                    setRegion('week_start', v)
                                }
                                options={options.week_starts
                                    .filter((d) => d !== 'monday')
                                    .map((d) => ({
                                        value: d,
                                        label: t(
                                            `workspace.settings.region.days.${d}`,
                                        ),
                                    }))}
                            />
                        </SettingsRow>
                        <SettingsRow
                            inline
                            title={t('workspace.settings.region.weekend.title')}
                            description={t(
                                'workspace.settings.region.weekend.desc',
                            )}
                        >
                            <RegionSelect
                                label={t(
                                    'workspace.settings.region.weekend.title',
                                )}
                                value={region.weekend}
                                onChange={(v) =>
                                    setRegion(
                                        'weekend',
                                        v as RegionPreferences['weekend'],
                                    )
                                }
                                disabled={disabled}
                                items={options.weekends.map((d) => ({
                                    value: d,
                                    label: t(
                                        `workspace.settings.region.days.${d}`,
                                    ),
                                }))}
                            />
                        </SettingsRow>
                    </SettingsSection>

                    <SettingsSection
                        title={t('workspace.settings.region.ai.title')}
                        description={t('workspace.settings.region.ai.desc')}
                    >
                        <div className="flex flex-col gap-3 px-5 py-4 sm:px-6">
                            {AI_LANGS.map((lang) => (
                                <Checkbox
                                    key={lang}
                                    label={t(
                                        `workspace.settings.region.ai.${lang}`,
                                    )}
                                    checked={region.ai_reply_languages.includes(
                                        lang,
                                    )}
                                    disabled={disabled}
                                    onCheckedChange={(v) =>
                                        setRegion(
                                            'ai_reply_languages',
                                            v === true
                                                ? Array.from(
                                                      new Set([
                                                          ...region.ai_reply_languages,
                                                          lang,
                                                      ]),
                                                  )
                                                : region.ai_reply_languages.filter(
                                                      (l) => l !== lang,
                                                  ),
                                        )
                                    }
                                />
                            ))}
                            {errors['region.ai_reply_languages'] ||
                            region.ai_reply_languages.length === 0 ? (
                                <p className="text-body-sm text-danger-text">
                                    {errors['region.ai_reply_languages'] ??
                                        t(
                                            'workspace.settings.region.ai.min_one',
                                        )}
                                </p>
                            ) : null}
                            <Link
                                href="/ai/persona"
                                className="text-label-sm text-link hover:underline"
                            >
                                {t('workspace.settings.region.ai.persona_link')}
                            </Link>
                        </div>
                    </SettingsSection>
                </div>

                <aside className="flex flex-col gap-4 rounded-lg border border-default bg-subtle p-5 xl:sticky xl:top-24 xl:w-[300px] xl:shrink-0">
                    <div className="flex flex-col gap-1">
                        <h2 className="text-h4 text-primary">
                            {t('workspace.settings.region.preview.title')}
                        </h2>
                        <p className="text-body-sm text-secondary">
                            {t('workspace.settings.region.preview.desc')}
                        </p>
                    </div>
                    <div className="flex flex-col gap-2 rounded-lg border border-default bg-surface p-4">
                        <div className="flex items-center justify-between gap-2">
                            <span className="font-mono-id text-label-sm text-secondary">
                                #DF-10492
                            </span>
                            <span className="text-caption text-secondary">
                                {t('workspace.settings.region.preview.today')},{' '}
                                {previewTime(region.time_format, digitLocale)}
                            </span>
                        </div>
                        <p className="text-label-lg text-primary">
                            {t('workspace.settings.region.preview.product')}
                        </p>
                        <p className="text-label text-primary">
                            {previewMoney(region.currency_display, digitLocale)}{' '}
                            · {previewDate(region.date_format, digitLocale)}
                        </p>
                        <p className="text-caption text-secondary">
                            {t('workspace.settings.region.preview.phone')}{' '}
                            01712-345678
                        </p>
                    </div>
                    <dl className="flex flex-col gap-2 text-body-sm">
                        <PreviewRow
                            term={t('workspace.settings.region.preview.digits')}
                            value={
                                digitLocale === 'bn'
                                    ? t(
                                          'workspace.settings.region.preview.digits_bn',
                                      )
                                    : t(
                                          'workspace.settings.region.preview.digits_latin',
                                      )
                            }
                        />
                        <PreviewRow
                            term={t('workspace.settings.region.preview.ids')}
                            value={t(
                                'workspace.settings.region.preview.ids_value',
                            )}
                        />
                        <PreviewRow
                            term={t('workspace.settings.region.preview.week')}
                            value={`${t(`workspace.settings.region.days_short.${region.week_start}`)} → ${
                                region.weekend === 'none'
                                    ? '—'
                                    : t(
                                          `workspace.settings.region.days_short.${region.weekend}`,
                                      )
                            }`}
                        />
                    </dl>
                </aside>
            </div>
        </form>
    );
}

function PreviewRow({ term, value }: { term: string; value: string }) {
    return (
        <div className="flex items-center justify-between gap-2">
            <dt className="text-secondary">{term}</dt>
            <dd className="text-label text-primary">{value}</dd>
        </div>
    );
}

function RegionSelect({
    label,
    value,
    onChange,
    items,
    disabled,
    className,
}: {
    label: string;
    value: string;
    onChange: (value: string) => void;
    items: { value: string; label: string }[];
    disabled?: boolean;
    className?: string;
}) {
    return (
        <Select value={value} onValueChange={onChange} disabled={disabled}>
            <SelectTrigger
                aria-label={label}
                className={className ?? 'sm:w-[180px]'}
                size="sm"
            >
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                {items.map((i) => (
                    <SelectItem key={i.value} value={i.value}>
                        {i.label}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
}

function previewTime(
    format: RegionPreferences['time_format'],
    locale: Locale,
): string {
    return localizeDigits(format === '24h' ? '11:08' : '11:08 AM', locale);
}

function previewMoney(
    display: RegionPreferences['currency_display'],
    locale: Locale,
): string {
    const amount = formatBDT(1245000, locale, { symbol: display === 'symbol' });

    return display === 'code' ? `BDT ${amount}` : amount;
}

function previewDate(
    format: RegionPreferences['date_format'],
    locale: Locale,
): string {
    const months = locale === 'bn' ? BN_MONTHS : EN_MONTHS;
    const text = {
        d_mmm_yyyy: `10 ${locale === 'bn' ? 'ডিসে' : months[11]} 2026`,
        d_mmmm_yyyy: `10 ${locale === 'bn' ? months[11] : 'December'} 2026`,
        dd_mm_yyyy: '10/12/2026',
        yyyy_mm_dd: '2026-12-10',
    }[format];

    return localizeDigits(text, locale);
}

RegionSettings.layout = () => ({
    breadcrumbs: [
        {
            label: translate('workspace.settings.breadcrumb'),
            href: settingsHome.url(),
        },
        { label: translate('workspace.settings.region.title') },
    ],
    settingsWide: true,
    settingsHideHeader: true,
});
