/**
 * Admin console · Admin users & roles building blocks (Figma 40:31425 list, 40:34152 invite dialog,
 * 40:32259 permission matrix): role chip, 2FA status, permission-level chip and the invite / change-role /
 * revoke-sessions dialogs. Deactivate / reactivate reuse ReasonDialog from ./dialogs.
 */
import { useForm } from '@inertiajs/react';
import { LogOut, Send, ShieldCheck, TriangleAlert, Users } from 'lucide-react';
import { Badge, type BadgeTone } from '@/components/ui/badge';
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
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { role as roleRoute } from '@/routes/admin/admins';
import { destroy as revokeSessionsRoute } from '@/routes/admin/admins/sessions';
import { store as storeInvite } from '@/routes/admin/admins/invites';

export type PlatformRoleKey =
    | 'super_admin'
    | 'support'
    | 'billing'
    | 'ai_reviewer'
    | 'content_manager'
    | 'engineer'
    | 'auditor';

export type RoleOption = {
    value: PlatformRoleKey;
    label: string;
    description: string;
};

export type AdminRow = {
    id: string;
    user_id: string;
    name: string | null;
    email: string | null;
    avatar_url: string | null;
    role: PlatformRoleKey;
    role_label: string;
    two_factor_enabled: boolean;
    two_factor_confirmed_at: string | null;
    passkeys_count: number;
    last_login_at: string | null;
    sessions_count: number;
    active: boolean;
    deactivated_at: string | null;
    deactivated_reason: string | null;
    is_self: boolean;
    created_at: string | null;
};

export type InviteRow = {
    id: string;
    email: string;
    role: PlatformRoleKey;
    role_label: string;
    status: string;
    expired: boolean;
    expires_at: string;
    last_sent_at: string | null;
    reason: string | null;
    invited_by?: string | null;
    created_at: string | null;
};

const ROLE_TONE: Record<PlatformRoleKey, BadgeTone> = {
    super_admin: 'brand',
    support: 'info',
    billing: 'info',
    ai_reviewer: 'ai',
    content_manager: 'info',
    engineer: 'info',
    auditor: 'neutral',
};

/** Role chip (Figma: Super Admin indigo, AI Quality Reviewer violet, Auditor grey, others blue). */
export function RoleChip({
    role,
    label,
}: {
    role: PlatformRoleKey;
    label: string;
}) {
    return (
        <Badge tone={ROLE_TONE[role] ?? 'neutral'} size="sm">
            {label}
        </Badge>
    );
}

/** "On (TOTP + key)" / "On (TOTP)" / "Pending setup" (Figma 2FA column). */
export function TwoFactorStatus({ admin }: { admin: AdminRow }) {
    if (!admin.two_factor_enabled) {
        return (
            <span className="inline-flex items-center gap-1.5 text-body-sm text-warning-text">
                <TriangleAlert className="size-4 shrink-0" aria-hidden />
                Pending setup
            </span>
        );
    }

    return (
        <span className="inline-flex items-center gap-1.5 text-body-sm text-primary">
            <ShieldCheck
                className="size-4 shrink-0 text-success-text"
                aria-hidden
            />
            {admin.passkeys_count > 0 ? 'On (TOTP + key)' : 'On (TOTP)'}
        </span>
    );
}

export type Level = 'none' | 'view' | 'edit' | 'approve';

const LEVEL: Record<Level, { tone: BadgeTone; label: string; dot: boolean }> = {
    approve: { tone: 'brand', label: 'Approve', dot: true },
    edit: { tone: 'success', label: 'Edit', dot: true },
    view: { tone: 'info', label: 'View', dot: true },
    none: { tone: 'neutral', label: 'None', dot: false },
};

/** Permission matrix cell (Figma 40:32259): Approve indigo · Edit green · View blue · None grey. */
export function LevelChip({ level }: { level: Level }) {
    const l = LEVEL[level] ?? LEVEL.none;

    return (
        <Badge tone={l.tone} size="sm" dot={l.dot}>
            {l.label}
        </Badge>
    );
}

/* -------------------------------------------------------------- Invite admin */

/** Invite admin (Figma 40:34152): work email, role with its one-line scope, reason. */
export function InviteAdminDialog({
    open,
    onOpenChange,
    roles,
    inviteDays,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    roles: RoleOption[];
    inviteDays: number;
}) {
    const form = useForm<{
        email: string;
        role: PlatformRoleKey;
        reason: string;
    }>({ email: '', role: 'support', reason: '' });
    const selected = roles.find((r) => r.value === form.data.role);

    const close = (o: boolean) => {
        onOpenChange(o);

        if (!o) {
            form.reset();
            form.clearErrors();
        }
    };

    return (
        <Dialog open={open} onOpenChange={close}>
            <DialogContent size="md" lang="en">
                <form
                    className="flex min-h-0 flex-col"
                    onSubmit={(e) => {
                        e.preventDefault();
                        form.submit(storeInvite(), {
                            preserveScroll: true,
                            onSuccess: () => close(false),
                        });
                    }}
                >
                    <DialogHeader className="flex-row items-start gap-3">
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-subtle text-brand-text">
                            <Users className="size-5" aria-hidden />
                        </span>
                        <span className="flex min-w-0 flex-col gap-1">
                            <DialogTitle>Invite admin</DialogTitle>
                            <DialogDescription className="text-body-sm">
                                They must set up 2FA before first access. Invite
                                link expires in {inviteDays} days.
                            </DialogDescription>
                        </span>
                    </DialogHeader>
                    <DialogBody className="flex flex-col gap-4">
                        <Field label="Work email" error={form.errors.email}>
                            <Input
                                type="email"
                                autoComplete="off"
                                value={form.data.email}
                                onChange={(e) =>
                                    form.setData('email', e.target.value)
                                }
                                placeholder="name@ecomaichat.com.bd"
                                invalid={!!form.errors.email}
                                required
                            />
                        </Field>
                        <Field
                            label="Role"
                            hint={selected?.description}
                            error={form.errors.role}
                        >
                            <Select
                                value={form.data.role}
                                onValueChange={(v) =>
                                    form.setData('role', v as PlatformRoleKey)
                                }
                            >
                                <SelectTrigger aria-label="Role">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {roles.map((r) => (
                                        <SelectItem
                                            key={r.value}
                                            value={r.value}
                                        >
                                            {r.label}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </Field>
                        <Field label="Reason" error={form.errors.reason}>
                            <Input
                                value={form.data.reason}
                                onChange={(e) =>
                                    form.setData('reason', e.target.value)
                                }
                                placeholder="e.g. Hiring: weekend support shift (HR-118)"
                                maxLength={500}
                                invalid={!!form.errors.reason}
                                required
                            />
                        </Field>
                    </DialogBody>
                    <DialogFooter className="border-t border-subtle bg-subtle">
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={() => close(false)}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            leadingIcon={<Send />}
                            loading={form.processing}
                            disabled={
                                !form.data.email.trim() ||
                                form.data.reason.trim().length < 5
                            }
                        >
                            Send invite
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

/* --------------------------------------------------------------- Change role */

/** Render with `key={admin?.id}` so the form starts from the admin's current role. */
export function ChangeRoleDialog({
    admin,
    roles,
    onOpenChange,
}: {
    admin: AdminRow | null;
    roles: RoleOption[];
    onOpenChange: (open: boolean) => void;
}) {
    const form = useForm<{ role: PlatformRoleKey; reason: string }>({
        role: admin?.role ?? 'support',
        reason: '',
    });
    const selected = roles.find((r) => r.value === form.data.role);

    return (
        <Dialog open={admin !== null} onOpenChange={onOpenChange}>
            <DialogContent size="sm" lang="en">
                {admin ? (
                    <form
                        className="flex min-h-0 flex-col"
                        onSubmit={(e) => {
                            e.preventDefault();
                            form.submit(roleRoute(admin.id), {
                                preserveScroll: true,
                                onSuccess: () => onOpenChange(false),
                            });
                        }}
                    >
                        <DialogHeader>
                            <DialogTitle>Change role</DialogTitle>
                            <DialogDescription className="text-body-sm">
                                {admin.name} · {admin.email}. Takes effect on
                                their next request and is written to the audit
                                log.
                            </DialogDescription>
                        </DialogHeader>
                        <DialogBody className="flex flex-col gap-4">
                            <Field
                                label="New role"
                                hint={selected?.description}
                                error={form.errors.role}
                            >
                                <Select
                                    value={form.data.role}
                                    onValueChange={(v) =>
                                        form.setData(
                                            'role',
                                            v as PlatformRoleKey,
                                        )
                                    }
                                >
                                    <SelectTrigger aria-label="New role">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {roles.map((r) => (
                                            <SelectItem
                                                key={r.value}
                                                value={r.value}
                                            >
                                                {r.label}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </Field>
                            <Field
                                label="Reason (audited)"
                                error={form.errors.reason}
                            >
                                <Textarea
                                    rows={3}
                                    value={form.data.reason}
                                    onChange={(e) =>
                                        form.setData('reason', e.target.value)
                                    }
                                    maxLength={500}
                                    invalid={!!form.errors.reason}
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
                            <Button
                                type="submit"
                                loading={form.processing}
                                disabled={
                                    form.data.role === admin.role ||
                                    form.data.reason.trim().length < 5
                                }
                            >
                                Change role
                            </Button>
                        </DialogFooter>
                    </form>
                ) : null}
            </DialogContent>
        </Dialog>
    );
}

/* ----------------------------------------------------------- Revoke sessions */

export function RevokeSessionsDialog({
    admin,
    onOpenChange,
}: {
    admin: AdminRow | null;
    onOpenChange: (open: boolean) => void;
}) {
    const form = useForm({ reason: '' });

    return (
        <Dialog
            open={admin !== null}
            onOpenChange={(o) => {
                onOpenChange(o);

                if (!o) {
                    form.reset();
                }
            }}
        >
            <DialogContent size="sm" lang="en">
                {admin ? (
                    <form
                        className="flex min-h-0 flex-col"
                        onSubmit={(e) => {
                            e.preventDefault();
                            form.submit(revokeSessionsRoute(admin.id), {
                                preserveScroll: true,
                                onSuccess: () => {
                                    onOpenChange(false);
                                    form.reset();
                                },
                            });
                        }}
                    >
                        <DialogHeader className="flex-row items-start gap-3">
                            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-danger-subtle text-danger-text">
                                <LogOut className="size-5" aria-hidden />
                            </span>
                            <span className="flex min-w-0 flex-col gap-1">
                                <DialogTitle>Revoke sessions</DialogTitle>
                                <DialogDescription className="text-body-sm">
                                    {admin.is_self
                                        ? 'Signs you out on every other device. This browser stays signed in.'
                                        : `Signs ${admin.name} out on every device and revokes their API tokens. They can sign in again with 2FA.`}
                                </DialogDescription>
                            </span>
                        </DialogHeader>
                        <DialogBody>
                            <Field
                                label="Reason (optional, audited)"
                                error={form.errors.reason}
                            >
                                <Input
                                    value={form.data.reason}
                                    onChange={(e) =>
                                        form.setData('reason', e.target.value)
                                    }
                                    placeholder="e.g. Lost laptop"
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
                            <Button
                                type="submit"
                                variant="danger"
                                leadingIcon={<LogOut />}
                                loading={form.processing}
                                disabled={
                                    form.data.reason.trim().length > 0 &&
                                    form.data.reason.trim().length < 5
                                }
                            >
                                Revoke {admin.sessions_count || ''} session
                                {admin.sessions_count === 1 ? '' : 's'}
                            </Button>
                        </DialogFooter>
                    </form>
                ) : null}
            </DialogContent>
        </Dialog>
    );
}
