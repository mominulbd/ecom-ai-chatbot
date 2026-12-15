/**
 * Admin console dialogs: start support session (Figma 34:127407) and the reason-required confirm used by
 * suspend / unsuspend (Figma 34:120395).
 */
import { useForm } from '@inertiajs/react';
import { Eye, Inbox, ShieldCheck } from 'lucide-react';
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
import { Textarea } from '@/components/ui/textarea';
import { useAdminAccess } from '@/hooks/use-admin-access';
import { cn } from '@/lib/utils';
import { start as startImpersonation } from '@/routes/admin/impersonation';
import { num, time } from './format';

export function ImpersonateDialog({
    open,
    onOpenChange,
    tenant,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    tenant: { id: string; name: string; slug: string };
}) {
    const form = useForm<{
        reason: string;
        ticket_ref: string;
        mode: 'read_only' | 'write';
        duration_min: number;
    }>({ reason: '', ticket_ref: '', mode: 'read_only', duration_min: 30 });
    // Write sessions need approve on impersonation (Super Admin); the server rejects them otherwise.
    const canWrite = useAdminAccess().canApprove('impersonation');
    const endsAt = new Date(
        Date.now() + form.data.duration_min * 60_000,
    ).toISOString();

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        form.submit(startImpersonation(tenant.id), {
            onSuccess: () => onOpenChange(false),
        });
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent size="md" lang="en">
                <form onSubmit={submit} className="flex min-h-0 flex-col">
                    <DialogHeader className="flex-row items-start gap-3">
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-danger-subtle text-danger-text">
                            <Eye className="size-5" aria-hidden />
                        </span>
                        <span className="flex flex-col gap-1">
                            <DialogTitle>Start support session</DialogTitle>
                            <DialogDescription className="text-body-sm">
                                {tenant.name} · {tenant.slug}. Every page view
                                and action is logged and visible to the tenant.
                            </DialogDescription>
                        </span>
                    </DialogHeader>
                    <DialogBody className="flex flex-col gap-4">
                        <Field
                            label="Reason (required)"
                            error={form.errors.reason}
                        >
                            <Textarea
                                value={form.data.reason}
                                onChange={(e) =>
                                    form.setData('reason', e.target.value)
                                }
                                maxLength={500}
                                showCount
                                rows={3}
                                required
                                minLength={10}
                                placeholder="Why do you need to see this workspace?"
                                invalid={!!form.errors.reason}
                            />
                        </Field>
                        <Field
                            label="Ticket link"
                            error={form.errors.ticket_ref}
                        >
                            <Input
                                leadingIcon={<Inbox />}
                                value={form.data.ticket_ref}
                                onChange={(e) =>
                                    form.setData('ticket_ref', e.target.value)
                                }
                                placeholder="#4907 · short summary"
                                maxLength={120}
                            />
                        </Field>
                        <fieldset className="flex flex-col gap-2">
                            <legend className="mb-2 text-label text-primary">
                                Access mode
                            </legend>
                            <div className="grid gap-3 sm:grid-cols-2">
                                {(
                                    [
                                        {
                                            value: 'read_only',
                                            title: 'Read-only (default)',
                                            body: 'View pages and settings. No sends, edits or exports.',
                                            icon: <Eye />,
                                        },
                                        {
                                            value: 'write',
                                            title: 'Write access',
                                            body: 'Super Admin only. Every write is logged with before/after.',
                                            icon: <ShieldCheck />,
                                        },
                                    ] as const
                                ).map((m) => {
                                    const active = form.data.mode === m.value;
                                    const disabled =
                                        m.value === 'write' && !canWrite;

                                    return (
                                        <label
                                            key={m.value}
                                            className={cn(
                                                'flex cursor-pointer flex-col gap-1 rounded-md border p-3 transition-colors has-[:focus-visible]:shadow-focus',
                                                disabled &&
                                                    'cursor-not-allowed opacity-50',
                                                active
                                                    ? 'border-focus bg-brand-subtle'
                                                    : 'border-default bg-surface hover:bg-hover',
                                            )}
                                        >
                                            <input
                                                type="radio"
                                                name="mode"
                                                value={m.value}
                                                checked={active}
                                                disabled={disabled}
                                                onChange={() =>
                                                    form.setData(
                                                        'mode',
                                                        m.value,
                                                    )
                                                }
                                                className="sr-only"
                                            />
                                            <span
                                                className={cn(
                                                    'flex items-center gap-2 text-label [&_svg]:size-4',
                                                    active
                                                        ? 'text-brand-text'
                                                        : 'text-primary',
                                                )}
                                            >
                                                {m.icon}
                                                {m.title}
                                            </span>
                                            <span className="text-caption text-secondary">
                                                {m.body}
                                            </span>
                                        </label>
                                    );
                                })}
                            </div>
                            {form.errors.mode ? (
                                <p className="text-caption text-danger-text">
                                    {form.errors.mode}
                                </p>
                            ) : null}
                        </fieldset>
                        <div className="flex flex-col gap-2">
                            <span className="text-label text-primary">
                                Duration
                            </span>
                            <SegmentedControl
                                label="Duration"
                                value={String(form.data.duration_min)}
                                onValueChange={(v) =>
                                    form.setData('duration_min', Number(v))
                                }
                                options={[15, 30, 60].map((m) => ({
                                    value: String(m),
                                    label: `${m} min`,
                                }))}
                                className="w-fit"
                            />
                        </div>
                        <div className="flex flex-col gap-1 rounded-md bg-subtle p-3">
                            <span className="text-caption text-secondary">
                                Tenant will see in their audit log
                            </span>
                            <span
                                lang="bn"
                                className="text-body-sm text-primary"
                            >
                                “Ecom AI Chat সাপোর্ট আপনার ওয়ার্কস্পেস দেখেছে
                                {form.data.ticket_ref
                                    ? `, কারণ: টিকিট ${form.data.ticket_ref}`
                                    : ''}
                                ”
                            </span>
                        </div>
                    </DialogBody>
                    <DialogFooter className="items-center">
                        <span className="me-auto flex items-center gap-1.5 text-caption text-secondary">
                            <ShieldCheck className="size-4" aria-hidden />
                            Session auto-ends at {time(endsAt)} ·{' '}
                            {num(form.data.duration_min)} min
                        </span>
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={() => onOpenChange(false)}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            leadingIcon={<Eye />}
                            loading={form.processing}
                            disabled={form.data.reason.trim().length < 10}
                        >
                            {form.data.mode === 'write'
                                ? 'Start write session'
                                : 'Start read-only session'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

/** Confirm dialog with a required, audited reason (suspend / unsuspend …). */
export function ReasonDialog({
    open,
    onOpenChange,
    title,
    description,
    confirmLabel,
    danger = false,
    action,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    title: string;
    description: React.ReactNode;
    confirmLabel: string;
    danger?: boolean;
    action: { url: string; method: 'post' | 'patch' | 'put' | 'delete' };
}) {
    const form = useForm({ reason: '' });

    return (
        <Dialog
            open={open}
            onOpenChange={(o) => {
                onOpenChange(o);
                if (!o) {
                    form.reset();
                }
            }}
        >
            <DialogContent size="sm" lang="en">
                <form
                    className="flex min-h-0 flex-col"
                    onSubmit={(e) => {
                        e.preventDefault();
                        form.submit(action, {
                            preserveScroll: true,
                            onSuccess: () => {
                                onOpenChange(false);
                                form.reset();
                            },
                        });
                    }}
                >
                    <DialogHeader>
                        <DialogTitle>{title}</DialogTitle>
                        <DialogDescription className="text-body-sm">
                            {description}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogBody>
                        <Field
                            label="Reason (audited)"
                            error={form.errors.reason}
                        >
                            <Textarea
                                value={form.data.reason}
                                onChange={(e) =>
                                    form.setData('reason', e.target.value)
                                }
                                rows={3}
                                maxLength={500}
                                required
                                invalid={!!form.errors.reason}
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
                        <Button
                            type="submit"
                            variant={danger ? 'danger' : 'primary'}
                            loading={form.processing}
                            disabled={form.data.reason.trim().length < 5}
                        >
                            {confirmLabel}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
