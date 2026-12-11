import { Head, useForm } from '@inertiajs/react';
import { CircleX, Info, Trash2, TriangleAlert } from 'lucide-react';
import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Dialog,
    DialogBody,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { SettingsPageHeader } from '@/components/workspace/settings/settings-page-header';
import {
    SettingsRow,
    SettingsSection,
} from '@/components/workspace/settings/settings-section';
import type {
    SettingsAbilities,
    WorkspaceSettings,
} from '@/components/workspace/settings/types';
import { t as translate, useT } from '@/i18n';
import { destroy, index as settingsHome } from '@/routes/workspace/settings';

type Props = {
    settings: WorkspaceSettings;
    stats: { members: number; channels: number };
    can: SettingsAbilities;
};

/** Data & privacy — Figma 15 Settings / Data & privacy 36:18058 + Delete workspace modal 36:18788. */
export default function DataPrivacySettings({ settings, stats, can }: Props) {
    const t = useT();
    const [open, setOpen] = React.useState(false);
    const form = useForm({ confirm_name: '', confirm_exported: false });
    const matches = form.data.confirm_name.trim() === settings.name.trim();

    function submit(e: React.FormEvent) {
        e.preventDefault();
        form.transform((d) => ({
            confirm_name: d.confirm_name,
            ...(d.confirm_exported ? { confirm_exported: true } : {}),
        }));
        form.delete(destroy.url(), {
            preserveScroll: true,
            onSuccess: () => setOpen(false),
        });
    }

    return (
        <div className="flex flex-col gap-6">
            <Head title={t('workspace.settings.data.title')} />
            <SettingsPageHeader
                title={t('workspace.settings.data.title')}
                description={t('workspace.settings.data.description')}
                info={t('workspace.settings.data.info')}
            />

            <SettingsSection
                title={t('workspace.settings.data.retention.title')}
            >
                {(['chats', 'audit', 'deleted'] as const).map((k) => (
                    <SettingsRow
                        key={k}
                        inline
                        title={t(
                            `workspace.settings.data.retention.${k}.title`,
                        )}
                        description={t(
                            `workspace.settings.data.retention.${k}.desc`,
                        )}
                    >
                        <span />
                    </SettingsRow>
                ))}
            </SettingsSection>

            <section className="overflow-hidden rounded-lg border border-danger bg-surface">
                <header className="border-b border-default px-5 py-4 sm:px-6">
                    <h2 className="text-h4 text-danger-text">
                        {t('workspace.settings.data.danger.title')}
                    </h2>
                </header>
                <div className="flex flex-col gap-4 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                    <div className="flex min-w-0 flex-col gap-1">
                        <h3 className="text-label-lg text-primary">
                            {t('workspace.settings.data.danger.row_title', {
                                name: settings.name,
                            })}
                        </h3>
                        <p className="text-body-sm text-secondary">
                            {t('workspace.settings.data.danger.row_desc')}
                        </p>
                        {!can.delete ? (
                            <p className="text-body-sm text-warning-text">
                                {t('workspace.settings.data.danger.owner_only')}
                            </p>
                        ) : null}
                    </div>
                    <Button
                        variant="danger"
                        leadingIcon={<Trash2 />}
                        disabled={!can.delete}
                        onClick={() => setOpen(true)}
                        className="shrink-0"
                    >
                        {t('workspace.settings.data.danger.button')}
                    </Button>
                </div>
            </section>

            <Dialog
                open={open}
                onOpenChange={(o) => (form.processing ? null : setOpen(o))}
            >
                <DialogContent size="md">
                    <form onSubmit={submit}>
                        <DialogHeader>
                            <div className="flex items-start gap-3">
                                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-danger-subtle text-danger">
                                    <TriangleAlert
                                        className="size-5"
                                        aria-hidden
                                    />
                                </span>
                                <div className="flex flex-col gap-1">
                                    <DialogTitle>
                                        {t(
                                            'workspace.settings.data.modal.title',
                                        )}
                                    </DialogTitle>
                                    <DialogDescription>
                                        {t(
                                            'workspace.settings.data.modal.subtitle',
                                            { name: settings.name },
                                        )}
                                    </DialogDescription>
                                </div>
                            </div>
                        </DialogHeader>
                        <DialogBody className="flex flex-col gap-4">
                            <ul className="flex flex-col gap-2">
                                {[
                                    t('workspace.settings.data.modal.channels'),
                                    t('workspace.settings.data.modal.team', {
                                        count: stats.members,
                                    }),
                                    t('workspace.settings.data.modal.invites'),
                                ].map((line) => (
                                    <li
                                        key={line}
                                        className="flex items-start gap-2 text-body-sm text-primary"
                                    >
                                        <CircleX
                                            className="mt-0.5 size-4 shrink-0 text-danger"
                                            aria-hidden
                                        />
                                        {line}
                                    </li>
                                ))}
                            </ul>
                            <p className="flex items-start gap-2 rounded-md bg-info-subtle p-3 text-body-sm text-primary">
                                <Info
                                    className="mt-0.5 size-4 shrink-0 text-info"
                                    aria-hidden
                                />
                                {t('workspace.settings.data.modal.restore')}
                            </p>
                            <Checkbox
                                label={t(
                                    'workspace.settings.data.modal.exported',
                                )}
                                checked={form.data.confirm_exported}
                                onCheckedChange={(v) =>
                                    form.setData('confirm_exported', v === true)
                                }
                            />
                            <Field
                                label={t(
                                    'workspace.settings.data.modal.type_name',
                                )}
                                hint={t(
                                    'workspace.settings.data.modal.type_hint',
                                    { name: settings.name },
                                )}
                                error={form.errors.confirm_name}
                            >
                                <Input
                                    value={form.data.confirm_name}
                                    onChange={(e) =>
                                        form.setData(
                                            'confirm_name',
                                            e.target.value,
                                        )
                                    }
                                    autoComplete="off"
                                    invalid={!!form.errors.confirm_name}
                                />
                            </Field>
                        </DialogBody>
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="secondary"
                                onClick={() => setOpen(false)}
                                disabled={form.processing}
                            >
                                {t('workspace.settings.data.modal.cancel')}
                            </Button>
                            <Button
                                type="submit"
                                variant="danger"
                                leadingIcon={<Trash2 />}
                                loading={form.processing}
                                disabled={
                                    !matches || !form.data.confirm_exported
                                }
                            >
                                {t('workspace.settings.data.modal.confirm')}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    );
}

DataPrivacySettings.layout = () => ({
    breadcrumbs: [
        {
            label: translate('workspace.settings.breadcrumb'),
            href: settingsHome.url(),
        },
        { label: translate('workspace.settings.data.title') },
    ],
    settingsWide: true,
    settingsHideHeader: true,
});
