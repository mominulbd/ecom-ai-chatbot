import { Head, useForm } from '@inertiajs/react';
import {
    Bell,
    Eye,
    Mail,
    MessageSquare,
    Moon,
    Smartphone,
    TriangleAlert,
} from 'lucide-react';
import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { SettingsPageHeader } from '@/components/workspace/settings/settings-page-header';
import type {
    NotificationChannel,
    NotificationPreferencesData,
} from '@/components/workspace/settings/types';
import { t as translate, useT } from '@/i18n';
import { localizeDigits } from '@/lib/format';
import { cn } from '@/lib/utils';
import { index as settingsHome } from '@/routes/workspace/settings';
import { update as updateNotifications } from '@/routes/workspace/settings/notifications';

type Props = {
    preferences: NotificationPreferencesData;
    contact: {
        email: string;
        email_verified: boolean;
        devices: number;
        phone: string | null;
    };
};

const CHANNELS: { key: NotificationChannel; icon: React.ElementType }[] = [
    { key: 'in_app', icon: Bell },
    { key: 'email', icon: Mail },
    { key: 'push', icon: Smartphone },
    { key: 'sms', icon: MessageSquare },
];

/** Notifications — Figma 15 Settings / Notifications 33:53582 (per member). */
export default function NotificationSettings({ preferences, contact }: Props) {
    const t = useT();
    const form = useForm({
        reset: false,
        events: preferences.events,
        quiet_hours: preferences.quiet_hours,
    });
    const events = form.data.events;
    const quiet = form.data.quiet_hours;
    const eventCount = Object.keys(events).length;

    const toggle = (
        event: string,
        channel: NotificationChannel,
        value: boolean,
    ) =>
        form.setData('events', {
            ...events,
            [event]: { ...events[event], [channel]: value },
        });

    function submit(e?: React.FormEvent) {
        e?.preventDefault();
        form.transform((d) => ({
            events: d.events,
            quiet_hours: d.quiet_hours,
        }));
        form.patch(updateNotifications.url(), {
            preserveScroll: true,
            onSuccess: () => form.setDefaults(),
        });
    }

    function resetDefaults() {
        form.transform(() => ({ reset: true }));
        form.patch(updateNotifications.url(), { preserveScroll: true });
    }

    return (
        <form onSubmit={submit} className="flex flex-col gap-6" noValidate>
            <Head title={t('workspace.settings.notifications.title')} />
            <SettingsPageHeader
                title={t('workspace.settings.notifications.title')}
                description={t('workspace.settings.notifications.description')}
                info={t('workspace.settings.notifications.info')}
                actions={
                    <Button
                        type="submit"
                        loading={form.processing}
                        disabled={!form.isDirty}
                    >
                        {t('workspace.settings.notifications.save')}
                    </Button>
                }
            />

            <section className="overflow-hidden rounded-lg border border-default bg-surface">
                <header className="flex items-start justify-between gap-4 px-5 py-4 sm:px-6 sm:py-5">
                    <div className="flex flex-col gap-1">
                        <h2 className="text-h4 text-primary">
                            {t('workspace.settings.notifications.table_title')}
                        </h2>
                        <p className="text-body-sm text-secondary">
                            {t('workspace.settings.notifications.table_meta', {
                                events: eventCount,
                                channels: CHANNELS.length,
                            })}
                        </p>
                    </div>
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={resetDefaults}
                        disabled={form.processing}
                    >
                        {t('workspace.settings.notifications.reset')}
                    </Button>
                </header>
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[640px] border-collapse">
                        <thead>
                            <tr className="border-y border-default bg-subtle">
                                <th
                                    scope="col"
                                    className="px-5 py-2.5 text-start text-label-sm text-secondary sm:px-6"
                                >
                                    {t(
                                        'workspace.settings.notifications.event',
                                    )}
                                </th>
                                {CHANNELS.map(({ key, icon: Icon }) => (
                                    <th
                                        key={key}
                                        scope="col"
                                        className="w-20 px-2 py-2.5 text-center text-label-sm text-secondary"
                                    >
                                        <span className="inline-flex items-center gap-1">
                                            <Icon
                                                className="size-3.5"
                                                aria-hidden
                                            />
                                            {t(
                                                `workspace.settings.notifications.channels.${key}`,
                                            )}
                                        </span>
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        {Object.entries(preferences.groups).map(
                            ([group, keys]) => (
                                <tbody key={group}>
                                    <tr>
                                        <th
                                            colSpan={5}
                                            scope="colgroup"
                                            className="px-5 pt-4 pb-1 text-start text-overline text-tertiary text-overline-case sm:px-6"
                                        >
                                            {t(
                                                `workspace.settings.notifications.groups.${group}`,
                                            )}
                                        </th>
                                    </tr>
                                    {keys.map((event) => {
                                        const critical =
                                            preferences.critical.includes(
                                                event,
                                            );
                                        const desc = t(
                                            `workspace.settings.notifications.events.${event}.desc`,
                                        );
                                        const title = t(
                                            `workspace.settings.notifications.events.${event}.title`,
                                        );

                                        return (
                                            <tr
                                                key={event}
                                                className="border-b border-subtle last:border-b-0"
                                            >
                                                <td className="px-5 py-3 sm:px-6">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <span className="text-label-lg text-primary">
                                                            {title}
                                                        </span>
                                                        {critical ? (
                                                            <Badge
                                                                tone="danger"
                                                                size="sm"
                                                            >
                                                                {t(
                                                                    'workspace.settings.notifications.critical',
                                                                )}
                                                            </Badge>
                                                        ) : null}
                                                    </div>
                                                    {desc ? (
                                                        <p className="mt-0.5 text-body-sm text-secondary">
                                                            {desc}
                                                        </p>
                                                    ) : null}
                                                </td>
                                                {CHANNELS.map(({ key }) => {
                                                    const value =
                                                        events[event]?.[key];
                                                    const unavailable =
                                                        key === 'sms' &&
                                                        !preferences.sms_events.includes(
                                                            event,
                                                        );
                                                    const locked =
                                                        key === 'in_app' &&
                                                        critical;

                                                    return (
                                                        <td
                                                            key={key}
                                                            className="px-2 py-3 text-center"
                                                        >
                                                            {unavailable ? (
                                                                <span
                                                                    className="text-tertiary"
                                                                    aria-label={t(
                                                                        'workspace.settings.notifications.not_available',
                                                                    )}
                                                                >
                                                                    —
                                                                </span>
                                                            ) : (
                                                                <span className="inline-flex justify-center">
                                                                    <Checkbox
                                                                        checked={
                                                                            locked
                                                                                ? true
                                                                                : value ===
                                                                                  true
                                                                        }
                                                                        disabled={
                                                                            locked
                                                                        }
                                                                        onCheckedChange={(
                                                                            v,
                                                                        ) =>
                                                                            toggle(
                                                                                event,
                                                                                key,
                                                                                v ===
                                                                                    true,
                                                                            )
                                                                        }
                                                                        aria-label={`${title} — ${t(`workspace.settings.notifications.channels.${key}`)}`}
                                                                    />
                                                                </span>
                                                            )}
                                                        </td>
                                                    );
                                                })}
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            ),
                        )}
                    </table>
                </div>
            </section>

            <div className="grid gap-4 lg:grid-cols-3">
                <section className="flex flex-col gap-4 rounded-lg border border-default bg-surface p-5">
                    <div className="flex items-center justify-between gap-2">
                        <h2 className="flex items-center gap-2 text-h4 text-primary">
                            <Moon className="size-5" aria-hidden />
                            {t('workspace.settings.notifications.quiet.title')}
                        </h2>
                        <Switch
                            checked={quiet.enabled}
                            onCheckedChange={(v) =>
                                form.setData('quiet_hours', {
                                    ...quiet,
                                    enabled: v,
                                })
                            }
                            aria-label={t(
                                'workspace.settings.notifications.quiet.title',
                            )}
                        />
                    </div>
                    <p className="text-body-sm text-secondary">
                        {t('workspace.settings.notifications.quiet.desc')}
                    </p>
                    <div
                        className={cn(
                            'flex items-center gap-2',
                            !quiet.enabled && 'opacity-60',
                        )}
                    >
                        <Input
                            type="time"
                            value={quiet.from}
                            disabled={!quiet.enabled}
                            onChange={(e) =>
                                form.setData('quiet_hours', {
                                    ...quiet,
                                    from: e.target.value,
                                })
                            }
                            aria-label={t(
                                'workspace.settings.notifications.quiet.from',
                            )}
                        />
                        <span className="shrink-0 text-body-sm text-secondary">
                            {t('workspace.settings.notifications.quiet.to')}
                        </span>
                        <Input
                            type="time"
                            value={quiet.to}
                            disabled={!quiet.enabled}
                            onChange={(e) =>
                                form.setData('quiet_hours', {
                                    ...quiet,
                                    to: e.target.value,
                                })
                            }
                            aria-label={t(
                                'workspace.settings.notifications.quiet.until',
                            )}
                        />
                    </div>
                    {form.errors[
                        'quiet_hours.from' as keyof typeof form.errors
                    ] ? (
                        <p className="text-body-sm text-danger-text">
                            {
                                form.errors[
                                    'quiet_hours.from' as keyof typeof form.errors
                                ]
                            }
                        </p>
                    ) : null}
                    <Checkbox
                        label={t(
                            'workspace.settings.notifications.quiet.allow_critical',
                        )}
                        checked={quiet.allow_critical}
                        disabled={!quiet.enabled}
                        onCheckedChange={(v) =>
                            form.setData('quiet_hours', {
                                ...quiet,
                                allow_critical: v === true,
                            })
                        }
                    />
                </section>

                <section className="flex flex-col gap-4 rounded-lg border border-default bg-surface p-5">
                    <div className="flex items-center justify-between gap-2">
                        <h2 className="flex items-center gap-2 text-h4 text-primary">
                            <Eye className="size-5" aria-hidden />
                            {t(
                                'workspace.settings.notifications.preview.title',
                            )}
                        </h2>
                        <Badge tone="neutral" size="sm">
                            {t(
                                'workspace.settings.notifications.preview.device',
                            )}
                        </Badge>
                    </div>
                    <div className="flex gap-3 rounded-lg bg-subtle p-3">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-brand text-on-brand">
                            <MessageSquare className="size-5" aria-hidden />
                        </span>
                        <div className="flex min-w-0 flex-col gap-0.5">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-label text-primary">
                                    Ecom AI Chat
                                </span>
                                <span className="text-caption text-secondary">
                                    {t(
                                        'workspace.settings.notifications.preview.now',
                                    )}
                                </span>
                            </div>
                            <p className="text-label text-primary">
                                {t(
                                    'workspace.settings.notifications.preview.sample_title',
                                )}
                            </p>
                            <p className="text-body-sm text-secondary">
                                {t(
                                    'workspace.settings.notifications.preview.sample_body',
                                )}
                            </p>
                        </div>
                    </div>
                </section>

                <section className="flex flex-col gap-4 rounded-lg border border-default bg-surface p-5">
                    <h2 className="flex items-center gap-2 text-h4 text-primary">
                        <Bell className="size-5" aria-hidden />
                        {t('workspace.settings.notifications.where.title')}
                    </h2>
                    <WhereRow
                        label={t(
                            'workspace.settings.notifications.where.email',
                        )}
                        badge={
                            contact.email_verified ? (
                                <Badge tone="success" size="sm">
                                    {t(
                                        'workspace.settings.notifications.where.verified',
                                    )}
                                </Badge>
                            ) : (
                                <Badge tone="warning" size="sm">
                                    {t(
                                        'workspace.settings.notifications.where.not_verified',
                                    )}
                                </Badge>
                            )
                        }
                        value={contact.email}
                    />
                    <WhereRow
                        label={t('workspace.settings.notifications.where.push')}
                        badge={
                            contact.devices > 0 ? (
                                <Badge tone="success" size="sm">
                                    {t(
                                        'workspace.settings.notifications.where.active',
                                    )}
                                </Badge>
                            ) : null
                        }
                        value={
                            contact.devices > 0
                                ? t(
                                      'workspace.settings.notifications.where.devices',
                                      { count: contact.devices },
                                  )
                                : t(
                                      'workspace.settings.notifications.where.no_devices',
                                  )
                        }
                    />
                    <WhereRow
                        label={t('workspace.settings.notifications.where.sms')}
                        badge={
                            <Badge tone="warning" size="sm">
                                {t(
                                    'workspace.settings.notifications.where.critical_only',
                                )}
                            </Badge>
                        }
                        value={
                            contact.phone
                                ? localizeDigits(contact.phone)
                                : t(
                                      'workspace.settings.notifications.where.no_phone',
                                  )
                        }
                    />
                </section>
            </div>
            {Object.values(form.errors).length ? (
                <p className="flex items-center gap-2 text-body-sm text-danger-text">
                    <TriangleAlert className="size-4" aria-hidden />
                    {Object.values(form.errors)[0]}
                </p>
            ) : null}
        </form>
    );
}

function WhereRow({
    label,
    badge,
    value,
}: {
    label: string;
    badge: React.ReactNode;
    value: string;
}) {
    return (
        <div className="flex flex-col gap-0.5">
            <div className="flex items-center justify-between gap-2">
                <span className="text-label text-secondary">{label}</span>
                {badge}
            </div>
            <span className="text-body-sm break-all text-primary">{value}</span>
        </div>
    );
}

NotificationSettings.layout = () => ({
    breadcrumbs: [
        {
            label: translate('workspace.settings.breadcrumb'),
            href: settingsHome.url(),
        },
        { label: translate('workspace.settings.notifications.title') },
    ],
    settingsWide: true,
    settingsHideHeader: true,
});
