import { Head, Link, router } from '@inertiajs/react';
import {
    LogOut,
    MailX,
    MoreHorizontal,
    Plus,
    RotateCcw,
    Send,
    Shield,
    Sparkles,
    UserCheck,
    UserCog,
    UserX,
    Users,
} from 'lucide-react';
import * as React from 'react';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { EmptyState } from '@/components/ui/empty-state';
import { IconButton } from '@/components/ui/icon-button';
import { PageHeader } from '@/components/ui/page-header';
import { Switch } from '@/components/ui/switch';
import {
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
    type AdminRow,
    ChangeRoleDialog,
    type InviteRow,
    InviteAdminDialog,
    RevokeSessionsDialog,
    RoleChip,
    type RoleOption,
    TwoFactorStatus,
} from '@/components/workspace/admin/admin-users';
import { ReasonDialog } from '@/components/workspace/admin/dialogs';
import { date, num, relative } from '@/components/workspace/admin/format';
import { Panel } from '@/components/workspace/admin/ui';
import {
    deactivate as deactivateRoute,
    index as adminsIndex,
    reactivate as reactivateRoute,
    roles as rolesRoute,
} from '@/routes/admin/admins';
import {
    destroy as cancelInvite,
    resend as resendInvite,
} from '@/routes/admin/admins/invites';

type Tab = 'users' | 'invites' | 'deactivated';

type Props = {
    tab: Tab;
    admins: AdminRow[];
    deactivated: AdminRow[];
    invites: InviteRow[];
    counts: {
        users: number;
        roles: number;
        invites: number;
        deactivated: number;
        without_2fa: number;
        sessions: number;
    };
    roles: RoleOption[];
    me: { user_id: string; is_super_admin: boolean };
    security: {
        require_2fa: boolean;
        session_hours: number;
        ip_allowlist: boolean;
        invite_days: number;
    };
};

/** "Now" for activity in the last 2 minutes, otherwise "4 min ago" (Figma "Last login"). */
function lastSeen(iso: string | null): string {
    if (!iso) {
        return 'Never';
    }

    return Date.now() - new Date(iso).getTime() < 120_000
        ? 'Now'
        : relative(iso);
}

/**
 * Admin console · Admin users & roles (Figma 40:31425). Users / Pending invites / Deactivated tabs, with the
 * Roles & permissions matrix (40:32259) on its own page. Every action is Super Admin only and audited.
 */
export default function AdminUsers({
    tab,
    admins,
    deactivated,
    invites,
    counts,
    roles,
    me,
    security,
}: Props) {
    const [inviting, setInviting] = React.useState(false);
    const [changing, setChanging] = React.useState<AdminRow | null>(null);
    const [revoking, setRevoking] = React.useState<AdminRow | null>(null);
    const [deactivating, setDeactivating] = React.useState<AdminRow | null>(
        null,
    );
    const [reactivating, setReactivating] = React.useState<AdminRow | null>(
        null,
    );
    const canManage = me.is_super_admin;
    const pendingSetup = admins.find((a) => !a.two_factor_enabled) ?? null;
    const nextInvite = invites.find((i) => !i.expired) ?? invites[0] ?? null;

    const switchTab = (value: string) => {
        if (value === 'roles') {
            router.visit(rolesRoute().url);

            return;
        }

        router.get(adminsIndex().url, value === 'users' ? {} : { tab: value }, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    };

    return (
        <>
            <Head title="Admin users & roles · Admin" />
            <PageHeader
                title="Admin users & roles"
                description="Invite operators, assign one of 7 roles, enforce 2FA and revoke sessions. Every change is audited and needs a Super Admin."
                actions={
                    <>
                        <Button
                            asChild
                            variant="secondary"
                            leadingIcon={<Shield />}
                        >
                            <Link href={rolesRoute().url}>
                                Permission matrix
                            </Link>
                        </Button>
                        <Button
                            leadingIcon={<Plus />}
                            onClick={() => setInviting(true)}
                            disabled={!canManage}
                        >
                            Invite admin
                        </Button>
                    </>
                }
            />

            <Tabs value={tab} onValueChange={switchTab}>
                <TabsList>
                    <TabsTrigger value="users" count={num(counts.users)}>
                        Users
                    </TabsTrigger>
                    <TabsTrigger value="roles" count={num(counts.roles)}>
                        Roles &amp; permissions
                    </TabsTrigger>
                    <TabsTrigger value="invites" count={num(counts.invites)}>
                        Pending invites
                    </TabsTrigger>
                    <TabsTrigger
                        value="deactivated"
                        count={num(counts.deactivated)}
                    >
                        Deactivated
                    </TabsTrigger>
                </TabsList>
            </Tabs>

            {tab === 'users' ? (
                <AdminsTable
                    rows={admins}
                    canManage={canManage}
                    invites={invites}
                    onChangeRole={setChanging}
                    onRevoke={setRevoking}
                    onDeactivate={setDeactivating}
                    onInvite={() => setInviting(true)}
                />
            ) : null}

            {tab === 'invites' ? (
                <InvitesTable
                    rows={invites}
                    canManage={canManage}
                    onInvite={() => setInviting(true)}
                />
            ) : null}

            {tab === 'deactivated' ? (
                <DeactivatedTable
                    rows={deactivated}
                    canManage={canManage}
                    onReactivate={setReactivating}
                />
            ) : null}

            <div className="grid gap-6 lg:grid-cols-2">
                <Panel title="Security policy">
                    <div className="flex flex-col gap-4">
                        <PolicyRow
                            label="Require 2FA for all admins"
                            checked={security.require_2fa}
                        />
                        <PolicyRow
                            label={`Admin sessions expire after ${num(security.session_hours, 1)} h`}
                            checked={security.session_hours > 0}
                        />
                        <PolicyRow
                            label="IP allowlist (office + VPN)"
                            checked={security.ip_allowlist}
                        />
                        <PolicyRow
                            label={`Invite links expire after ${num(security.invite_days)} days`}
                            checked
                        />
                        <p className="text-caption text-secondary">
                            Managed in the admin security configuration.{' '}
                            {num(counts.sessions)} active admin session
                            {counts.sessions === 1 ? '' : 's'} right now.
                        </p>
                    </div>
                </Panel>

                {pendingSetup || nextInvite ? (
                    <div className="flex items-start gap-3 self-start rounded-lg bg-accent-subtle p-4">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-surface text-accent">
                            <Sparkles className="size-4" aria-hidden />
                        </span>
                        <div className="flex min-w-0 flex-1 flex-col gap-1">
                            <p className="text-label-lg text-accent-text">
                                {pendingSetup
                                    ? `${firstName(pendingSetup.name)} hasn’t finished 2FA setup`
                                    : `Invite for ${nextInvite?.email} is pending`}
                            </p>
                            <p className="text-body-sm text-primary">
                                {pendingSetup
                                    ? 'Access to every admin page stays blocked until 2FA is enrolled.'
                                    : `${nextInvite?.role_label} invite ${nextInvite?.expired ? 'has expired' : `expires ${date(nextInvite?.expires_at, false)}`}. Access stays blocked until 2FA is enrolled.`}
                            </p>
                        </div>
                        {nextInvite && !pendingSetup && canManage ? (
                            <Button
                                size="sm"
                                variant="secondary"
                                leadingIcon={<Send />}
                                onClick={() =>
                                    router.post(
                                        resendInvite(nextInvite.id).url,
                                        {},
                                        { preserveScroll: true },
                                    )
                                }
                            >
                                Resend
                            </Button>
                        ) : null}
                    </div>
                ) : null}
            </div>

            <InviteAdminDialog
                open={inviting}
                onOpenChange={setInviting}
                roles={roles}
                inviteDays={security.invite_days}
            />
            <ChangeRoleDialog
                key={changing?.id ?? 'none'}
                admin={changing}
                roles={roles}
                onOpenChange={(o) => !o && setChanging(null)}
            />
            <RevokeSessionsDialog
                admin={revoking}
                onOpenChange={(o) => !o && setRevoking(null)}
            />
            {deactivating ? (
                <ReasonDialog
                    open
                    onOpenChange={(o) => !o && setDeactivating(null)}
                    title={`Deactivate ${deactivating.name}?`}
                    description="They lose admin console access at once and are signed out everywhere. Their role is kept so you can reactivate them later."
                    confirmLabel="Deactivate"
                    danger
                    action={deactivateRoute(deactivating.id)}
                />
            ) : null}
            {reactivating ? (
                <ReasonDialog
                    open
                    onOpenChange={(o) => !o && setReactivating(null)}
                    title={`Reactivate ${reactivating.name}?`}
                    description={`They get back admin console access as ${reactivating.role_label}. 2FA is still required.`}
                    confirmLabel="Reactivate"
                    action={reactivateRoute(reactivating.id)}
                />
            ) : null}
        </>
    );
}

AdminUsers.layout = { breadcrumbs: [{ label: 'Admin users & roles' }] };

function firstName(name: string | null): string {
    return (name ?? 'This admin').split(/\s+/)[0];
}

function PolicyRow({ label, checked }: { label: string; checked: boolean }) {
    return (
        <div className="flex items-center justify-between gap-4">
            <span className="text-body-sm text-primary">{label}</span>
            <Switch
                checked={checked}
                disabled
                aria-label={label}
                className="disabled:opacity-100"
            />
        </div>
    );
}

function AdminIdentity({ admin }: { admin: AdminRow }) {
    return (
        <span className="flex min-w-0 items-center gap-3">
            <Avatar
                name={admin.name ?? admin.email ?? '?'}
                src={admin.avatar_url}
                size="sm"
            />
            <span className="flex min-w-0 flex-col">
                <span className="truncate text-label text-primary">
                    {admin.name}
                    {admin.is_self ? (
                        <span className="ms-1.5 text-caption text-secondary">
                            (you)
                        </span>
                    ) : null}
                </span>
                <span className="truncate text-caption text-secondary">
                    {admin.email}
                </span>
            </span>
        </span>
    );
}

function AdminsTable({
    rows,
    canManage,
    invites,
    onChangeRole,
    onRevoke,
    onDeactivate,
    onInvite,
}: {
    rows: AdminRow[];
    canManage: boolean;
    invites: InviteRow[];
    onChangeRole: (a: AdminRow) => void;
    onRevoke: (a: AdminRow) => void;
    onDeactivate: (a: AdminRow) => void;
    onInvite: () => void;
}) {
    if (rows.length === 0) {
        return (
            <EmptyState
                icon={<Users />}
                title="No admins yet"
                description="Invite the first operator. They set up 2FA before their first access."
                actions={
                    canManage ? (
                        <Button leadingIcon={<Plus />} onClick={onInvite}>
                            Invite admin
                        </Button>
                    ) : null
                }
            />
        );
    }

    return (
        <TableContainer>
            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead>Admin</TableHead>
                        <TableHead>Role</TableHead>
                        <TableHead>2FA</TableHead>
                        <TableHead>Last login</TableHead>
                        <TableHead>Sessions</TableHead>
                        <TableHead className="w-[1%]">
                            <span className="sr-only">Actions</span>
                        </TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {rows.map((a) => {
                        const pendingInvite = invites.find(
                            (i) =>
                                i.email.toLowerCase() ===
                                (a.email ?? '').toLowerCase(),
                        );

                        return (
                            <TableRow key={a.id}>
                                <TableCell>
                                    <AdminIdentity admin={a} />
                                </TableCell>
                                <TableCell>
                                    <RoleChip
                                        role={a.role}
                                        label={a.role_label}
                                    />
                                </TableCell>
                                <TableCell>
                                    <TwoFactorStatus admin={a} />
                                </TableCell>
                                <TableCell className="text-body-sm whitespace-nowrap text-secondary">
                                    {lastSeen(a.last_login_at)}
                                </TableCell>
                                <TableCell className="text-body-sm whitespace-nowrap text-primary tabular">
                                    {num(a.sessions_count)} active
                                </TableCell>
                                <TableCell>
                                    <span className="flex items-center justify-end gap-1">
                                        {pendingInvite && canManage ? (
                                            <Button
                                                size="sm"
                                                variant="ghost"
                                                leadingIcon={<Send />}
                                                onClick={() =>
                                                    router.post(
                                                        resendInvite(
                                                            pendingInvite.id,
                                                        ).url,
                                                        {},
                                                        {
                                                            preserveScroll: true,
                                                        },
                                                    )
                                                }
                                            >
                                                Resend invite
                                            </Button>
                                        ) : (
                                            <Button
                                                size="sm"
                                                variant="ghost"
                                                leadingIcon={<LogOut />}
                                                disabled={
                                                    !canManage ||
                                                    a.sessions_count === 0
                                                }
                                                onClick={() => onRevoke(a)}
                                            >
                                                Revoke sessions
                                            </Button>
                                        )}
                                        <RowMenu
                                            admin={a}
                                            canManage={canManage}
                                            onChangeRole={onChangeRole}
                                            onRevoke={onRevoke}
                                            onDeactivate={onDeactivate}
                                        />
                                    </span>
                                </TableCell>
                            </TableRow>
                        );
                    })}
                </TableBody>
            </Table>
        </TableContainer>
    );
}

function RowMenu({
    admin,
    canManage,
    onChangeRole,
    onRevoke,
    onDeactivate,
}: {
    admin: AdminRow;
    canManage: boolean;
    onChangeRole: (a: AdminRow) => void;
    onRevoke: (a: AdminRow) => void;
    onDeactivate: (a: AdminRow) => void;
}) {
    const selfNote = 'You cannot change your own role or deactivate yourself';

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <IconButton
                    size="sm"
                    label={`More actions for ${admin.name}`}
                    icon={<MoreHorizontal />}
                    disabled={!canManage}
                />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuItem
                    disabled={admin.is_self}
                    title={admin.is_self ? selfNote : undefined}
                    onSelect={() => onChangeRole(admin)}
                >
                    <UserCog />
                    Change role
                </DropdownMenuItem>
                <DropdownMenuItem
                    disabled={admin.sessions_count === 0}
                    onSelect={() => onRevoke(admin)}
                >
                    <LogOut />
                    Revoke all sessions
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                    destructive
                    disabled={admin.is_self}
                    title={admin.is_self ? selfNote : undefined}
                    onSelect={() => onDeactivate(admin)}
                >
                    <UserX />
                    Deactivate
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

function InvitesTable({
    rows,
    canManage,
    onInvite,
}: {
    rows: InviteRow[];
    canManage: boolean;
    onInvite: () => void;
}) {
    if (rows.length === 0) {
        return (
            <EmptyState
                icon={<Send />}
                title="No pending invites"
                description="Invites you send appear here until they are accepted, canceled or expire."
                actions={
                    canManage ? (
                        <Button leadingIcon={<Plus />} onClick={onInvite}>
                            Invite admin
                        </Button>
                    ) : null
                }
            />
        );
    }

    return (
        <TableContainer>
            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead>Email</TableHead>
                        <TableHead>Role</TableHead>
                        <TableHead>Invited</TableHead>
                        <TableHead>Expires</TableHead>
                        <TableHead>Reason</TableHead>
                        <TableHead className="w-[1%]">
                            <span className="sr-only">Actions</span>
                        </TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {rows.map((i) => (
                        <TableRow key={i.id}>
                            <TableCell>
                                <span className="flex min-w-0 items-center gap-3">
                                    <Avatar name={i.email} size="sm" />
                                    <span className="truncate text-label text-primary">
                                        {i.email}
                                    </span>
                                </span>
                            </TableCell>
                            <TableCell>
                                <RoleChip role={i.role} label={i.role_label} />
                            </TableCell>
                            <TableCell className="text-body-sm whitespace-nowrap text-secondary">
                                <span className="flex flex-col">
                                    <span>
                                        {relative(
                                            i.last_sent_at ?? i.created_at,
                                        )}
                                    </span>
                                    {i.invited_by ? (
                                        <span className="text-caption">
                                            by {i.invited_by}
                                        </span>
                                    ) : null}
                                </span>
                            </TableCell>
                            <TableCell className="text-body-sm whitespace-nowrap">
                                {i.expired ? (
                                    <span className="text-danger-text">
                                        Expired
                                    </span>
                                ) : (
                                    <span className="text-secondary">
                                        {date(i.expires_at, false)}
                                    </span>
                                )}
                            </TableCell>
                            <TableCell className="max-w-[260px] text-body-sm text-secondary">
                                <span className="line-clamp-2">
                                    {i.reason ?? '—'}
                                </span>
                            </TableCell>
                            <TableCell>
                                <span className="flex items-center justify-end gap-1">
                                    <Button
                                        size="sm"
                                        variant="ghost"
                                        leadingIcon={<Send />}
                                        disabled={!canManage}
                                        onClick={() =>
                                            router.post(
                                                resendInvite(i.id).url,
                                                {},
                                                { preserveScroll: true },
                                            )
                                        }
                                    >
                                        Resend invite
                                    </Button>
                                    <IconButton
                                        size="sm"
                                        label={`Cancel invite for ${i.email}`}
                                        icon={<MailX />}
                                        disabled={!canManage}
                                        onClick={() =>
                                            router.delete(
                                                cancelInvite(i.id).url,
                                                { preserveScroll: true },
                                            )
                                        }
                                    />
                                </span>
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </TableContainer>
    );
}

function DeactivatedTable({
    rows,
    canManage,
    onReactivate,
}: {
    rows: AdminRow[];
    canManage: boolean;
    onReactivate: (a: AdminRow) => void;
}) {
    if (rows.length === 0) {
        return (
            <EmptyState
                icon={<UserCheck />}
                title="No deactivated admins"
                description="Deactivated admins lose console access at once and appear here with the reason."
            />
        );
    }

    return (
        <TableContainer>
            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead>Admin</TableHead>
                        <TableHead>Role</TableHead>
                        <TableHead>Deactivated</TableHead>
                        <TableHead>Reason</TableHead>
                        <TableHead className="w-[1%]">
                            <span className="sr-only">Actions</span>
                        </TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {rows.map((a) => (
                        <TableRow key={a.id}>
                            <TableCell>
                                <AdminIdentity admin={a} />
                            </TableCell>
                            <TableCell>
                                <RoleChip role={a.role} label={a.role_label} />
                            </TableCell>
                            <TableCell className="text-body-sm whitespace-nowrap text-secondary">
                                {relative(a.deactivated_at)}
                            </TableCell>
                            <TableCell className="max-w-[320px] text-body-sm text-secondary">
                                <span className="line-clamp-2">
                                    {a.deactivated_reason ?? '—'}
                                </span>
                            </TableCell>
                            <TableCell>
                                <Button
                                    size="sm"
                                    variant="ghost"
                                    leadingIcon={<RotateCcw />}
                                    disabled={!canManage}
                                    onClick={() => onReactivate(a)}
                                >
                                    Reactivate
                                </Button>
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </TableContainer>
    );
}
