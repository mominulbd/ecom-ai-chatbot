import { useForm } from '@inertiajs/react';
import { Info, Send } from 'lucide-react';
import * as React from 'react';
import { Badge } from '@/components/ui/badge';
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
import { useT } from '@/i18n';
import { cn } from '@/lib/utils';
import workspaceRoutes from '@/routes/workspace';

type RoleOption = 'admin' | 'agent' | 'viewer' | 'custom';

/**
 * Invite member modal — Figma 13 Team · Invite (33:44004): email / SMS segmented switch (SMS = Phase 2),
 * comma-separated emails, role cards (admin, agent; viewer + custom role shown as Phase 2), seat note.
 */
export function InviteDialog({
    open,
    onOpenChange,
    workspaceName,
    freeSeats,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    workspaceName: string;
    freeSeats: number;
}) {
    const t = useT();
    const form = useForm<{ emails: string; role: 'admin' | 'agent' }>({
        emails: '',
        role: 'agent',
    });
    const count = form.data.emails.split(/[\s,;]+/).filter(Boolean).length;
    const emailError =
        form.errors.emails ??
        Object.entries(form.errors).find(([k]) => k.startsWith('emails.'))?.[1];

    React.useEffect(() => {
        if (!open) {
            form.reset();
            form.clearErrors();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        form.post(workspaceRoutes.team.invitations.store.url(), {
            preserveScroll: true,
            onSuccess: () => onOpenChange(false),
        });
    };

    const roles: { key: RoleOption; disabled?: boolean }[] = [
        { key: 'admin' },
        { key: 'agent' },
        { key: 'viewer', disabled: true },
        { key: 'custom', disabled: true },
    ];

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                size="lg"
                closeLabel={t('workspace.team.invite.cancel')}
            >
                <form onSubmit={submit} className="flex min-h-0 flex-col">
                    <DialogHeader>
                        <DialogTitle>
                            {t('workspace.team.invite.title')}
                        </DialogTitle>
                        <DialogDescription>
                            {t('workspace.team.invite.description', {
                                workspace: workspaceName,
                            })}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogBody className="flex flex-col gap-5">
                        <SegmentedControl
                            value="email"
                            // SMS invitations are Phase 2: the option is shown but stays unselectable.
                            onValueChange={() => undefined}
                            label={t('workspace.team.invite.via_email')}
                            options={[
                                {
                                    value: 'email',
                                    label: t('workspace.team.invite.via_email'),
                                },
                                {
                                    value: 'sms',
                                    label: t('workspace.team.invite.via_sms'),
                                },
                            ]}
                            className="w-fit"
                        />
                        <Field
                            label={t('workspace.team.invite.emails')}
                            hint={t('workspace.team.invite.emails_hint')}
                            error={emailError}
                        >
                            <Input
                                autoFocus
                                type="text"
                                inputMode="email"
                                autoComplete="off"
                                value={form.data.emails}
                                onChange={(e) =>
                                    form.setData('emails', e.target.value)
                                }
                                placeholder={t(
                                    'workspace.team.invite.emails_placeholder',
                                )}
                                invalid={Boolean(emailError)}
                            />
                        </Field>
                        <fieldset className="flex flex-col gap-2">
                            <legend className="mb-2 text-label-lg text-primary">
                                {t('workspace.team.invite.role')}
                            </legend>
                            <div
                                role="radiogroup"
                                className="grid gap-2 sm:grid-cols-2"
                            >
                                {roles.map(({ key, disabled }) => {
                                    const selected = form.data.role === key;

                                    return (
                                        <button
                                            key={key}
                                            type="button"
                                            role="radio"
                                            aria-checked={selected}
                                            disabled={disabled}
                                            onClick={() =>
                                                !disabled &&
                                                form.setData(
                                                    'role',
                                                    key as 'admin' | 'agent',
                                                )
                                            }
                                            className={cn(
                                                'flex items-start gap-3 rounded-lg border p-4 text-start transition-colors outline-none focus-visible:shadow-focus',
                                                selected
                                                    ? 'border-focus bg-brand-subtle'
                                                    : 'border-default bg-surface hover:bg-hover',
                                                disabled &&
                                                    'cursor-not-allowed opacity-60 hover:bg-surface',
                                            )}
                                        >
                                            <span
                                                aria-hidden
                                                className={cn(
                                                    'mt-0.5 size-4 shrink-0 rounded-full border border-control bg-surface',
                                                    selected &&
                                                        'border-[5px] border-brand',
                                                    disabled &&
                                                        'border-default bg-muted',
                                                )}
                                            />
                                            <span className="flex flex-col gap-1">
                                                <span className="flex items-center gap-2 text-label-lg text-primary">
                                                    {t(
                                                        `workspace.team.roles.${key}`,
                                                    )}
                                                    {disabled ? (
                                                        <Badge size="sm">
                                                            {t(
                                                                'workspace.team.phase2',
                                                            )}
                                                        </Badge>
                                                    ) : null}
                                                </span>
                                                <span className="text-body-sm text-secondary">
                                                    {t(
                                                        `workspace.team.role_descriptions.${key}`,
                                                    )}
                                                </span>
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        </fieldset>
                        {count > 0 ? (
                            <p
                                className={cn(
                                    'flex items-start gap-2 rounded-lg p-3 text-body-sm',
                                    count > freeSeats
                                        ? 'bg-warning-subtle text-warning-text'
                                        : 'bg-info-subtle text-info-text',
                                )}
                            >
                                <Info
                                    className="mt-0.5 size-4 shrink-0"
                                    aria-hidden
                                />
                                {t('workspace.team.invite.seat_note', {
                                    count,
                                    free: Math.max(0, freeSeats),
                                })}
                            </p>
                        ) : null}
                    </DialogBody>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={() => onOpenChange(false)}
                        >
                            {t('workspace.team.invite.cancel')}
                        </Button>
                        <Button
                            type="submit"
                            leadingIcon={<Send />}
                            loading={form.processing}
                            disabled={count === 0}
                        >
                            {t('workspace.team.invite.send')}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
