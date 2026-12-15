/**
 * Incident dialogs for Admin → System health: declare / edit (EN + BN tenant banner), post update, resolve.
 */
import { useForm } from '@inertiajs/react';
import * as React from 'react';
import { Button } from '@/components/ui/button';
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
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import {
    resolve as resolveRoute,
    store,
    update,
} from '@/routes/admin/system/incidents';
import { store as postUpdate } from '@/routes/admin/system/incidents/updates';
import type { Incident, IncidentSeverity } from './types';

const SEVERITIES: { value: IncidentSeverity; label: string }[] = [
    { value: 'minor', label: 'Minor' },
    { value: 'major', label: 'Major' },
    { value: 'critical', label: 'Critical' },
];

type DialogProps = { open: boolean; onOpenChange: (open: boolean) => void };

/** Declare a new incident, or edit the active one when `incident` is given. */
export function IncidentDialog({
    open,
    onOpenChange,
    incident,
}: DialogProps & { incident: Incident | null }) {
    const values = (i: Incident | null) => ({
        title: i?.title ?? '',
        severity: (i?.severity ?? 'major') as IncidentSeverity,
        message_en: i?.message_en ?? '',
        message_bn: i?.message_bn ?? '',
        show_banner: i?.show_banner ?? true,
        reason: '',
    });
    const form = useForm(values(incident));
    // Freeze the mode while open so the title does not flip during the close animation.
    const [target, setTarget] = React.useState<Incident | null>(incident);

    React.useEffect(() => {
        if (open) {
            setTarget(incident);
            form.setData(values(incident));
            form.clearErrors();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    const editing = target !== null;

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent size="md" lang="en">
                <form
                    className="flex min-h-0 flex-col"
                    onSubmit={(e) => {
                        e.preventDefault();
                        form.submit(target ? update(target.id) : store(), {
                            preserveScroll: true,
                            onSuccess: () => onOpenChange(false),
                        });
                    }}
                >
                    <DialogHeader>
                        <DialogTitle>
                            {target
                                ? `Update ${target.code}`
                                : 'Declare incident'}
                        </DialogTitle>
                        <DialogDescription className="text-body-sm">
                            {editing
                                ? 'Changes to the message update the tenant banner right away.'
                                : 'Starts the incident timeline. The banner is shown to every tenant in Bangla or English.'}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogBody className="flex flex-col gap-4">
                        <Field label="Title" error={form.errors.title} required>
                            <Input
                                value={form.data.title}
                                onChange={(e) =>
                                    form.setData('title', e.target.value)
                                }
                                placeholder="Meta Graph API degraded (Instagram & Messenger sends)"
                                maxLength={160}
                                required
                            />
                        </Field>
                        <Field label="Severity" error={form.errors.severity}>
                            <SegmentedControl
                                label="Severity"
                                value={form.data.severity}
                                onValueChange={(v) =>
                                    form.setData('severity', v)
                                }
                                options={SEVERITIES}
                            />
                        </Field>
                        <Field
                            label="Tenant banner · English"
                            hint="Short and plain: what is affected and what tenants should do."
                            error={form.errors.message_en}
                            required
                        >
                            <Textarea
                                rows={2}
                                maxLength={500}
                                value={form.data.message_en}
                                onChange={(e) =>
                                    form.setData('message_en', e.target.value)
                                }
                                required
                            />
                        </Field>
                        <Field
                            label="Tenant banner · Bangla"
                            error={form.errors.message_bn}
                            required
                        >
                            <Textarea
                                lang="bn"
                                rows={2}
                                maxLength={500}
                                value={form.data.message_bn}
                                onChange={(e) =>
                                    form.setData('message_bn', e.target.value)
                                }
                                required
                            />
                        </Field>
                        {editing ? null : (
                            <Switch
                                checked={form.data.show_banner}
                                onCheckedChange={(v) =>
                                    form.setData('show_banner', v)
                                }
                                label="Show incident banner to tenants"
                                description="You can turn it off later from the timeline."
                            />
                        )}
                        <Field
                            label="Internal note (audit log)"
                            hint="Optional. Stored with the audit entry, never shown to tenants."
                            error={form.errors.reason}
                        >
                            <Input
                                value={form.data.reason}
                                onChange={(e) =>
                                    form.setData('reason', e.target.value)
                                }
                                maxLength={500}
                            />
                        </Field>
                    </DialogBody>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={() => onOpenChange(false)}
                        >
                            Cancel
                        </Button>
                        <Button type="submit" loading={form.processing}>
                            {editing ? 'Save changes' : 'Declare incident'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

export function PostUpdateDialog({
    open,
    onOpenChange,
    incident,
}: DialogProps & { incident: Incident }) {
    const form = useForm({ body: '' });

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent size="sm" lang="en">
                <form
                    className="flex min-h-0 flex-col"
                    onSubmit={(e) => {
                        e.preventDefault();
                        form.submit(postUpdate(incident.id), {
                            preserveScroll: true,
                            onSuccess: () => {
                                form.reset();
                                onOpenChange(false);
                            },
                        });
                    }}
                >
                    <DialogHeader>
                        <DialogTitle>Post update</DialogTitle>
                        <DialogDescription className="text-body-sm">
                            Added to the {incident.code} timeline for the team.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogBody>
                        <Field label="Update" error={form.errors.body} required>
                            <Textarea
                                rows={4}
                                maxLength={1000}
                                value={form.data.body}
                                onChange={(e) =>
                                    form.setData('body', e.target.value)
                                }
                                placeholder="Root cause found; retrying with back-off."
                                required
                            />
                        </Field>
                    </DialogBody>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={() => onOpenChange(false)}
                        >
                            Cancel
                        </Button>
                        <Button type="submit" loading={form.processing}>
                            Post update
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

export function ResolveDialog({
    open,
    onOpenChange,
    incident,
}: DialogProps & { incident: Incident }) {
    const form = useForm({ note: '' });

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent size="sm" lang="en">
                <form
                    className="flex min-h-0 flex-col"
                    onSubmit={(e) => {
                        e.preventDefault();
                        form.submit(resolveRoute(incident.id), {
                            preserveScroll: true,
                            onSuccess: () => {
                                form.reset();
                                onOpenChange(false);
                            },
                        });
                    }}
                >
                    <DialogHeader>
                        <DialogTitle>Resolve {incident.code}?</DialogTitle>
                        <DialogDescription className="text-body-sm">
                            Closes the timeline and removes the tenant banner.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogBody>
                        <Field
                            label="Closing note"
                            hint="Optional. Shown on the timeline and stored in the audit log."
                            error={form.errors.note}
                        >
                            <Textarea
                                rows={3}
                                maxLength={1000}
                                value={form.data.note}
                                onChange={(e) =>
                                    form.setData('note', e.target.value)
                                }
                            />
                        </Field>
                    </DialogBody>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={() => onOpenChange(false)}
                        >
                            Cancel
                        </Button>
                        <Button type="submit" loading={form.processing}>
                            Resolve incident
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
