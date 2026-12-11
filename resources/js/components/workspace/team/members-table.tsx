import { router } from '@inertiajs/react';
import {
    Copy,
    LogOut,
    MoreHorizontal,
    Send,
    ShieldCheck,
    TriangleAlert,
    UserMinus,
    UserRound,
    UserRoundCog,
    Crown,
    X,
} from 'lucide-react';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import type { BadgeTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { IconButton } from '@/components/ui/icon-button';
import {
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { toast } from '@/components/ui/toaster';
import { useT } from '@/i18n';
import { formatNumber, formatRelative } from '@/lib/format';
import workspaceRoutes from '@/routes/workspace';
import type { TeamInvitation, TeamMember, TeamRole } from './types';

const ROLE_TONE: Record<TeamRole, BadgeTone> = {
    owner: 'brand',
    admin: 'info',
    agent: 'neutral',
};
const STATUS_TONE: Record<string, BadgeTone> = {
    online: 'success',
    away: 'warning',
    offline: 'neutral',
    invited: 'warning',
    expired: 'danger',
};

export type MemberAction =
    | { type: 'remove'; member: TeamMember }
    | { type: 'transfer'; member: TeamMember }
    | { type: 'leave' };

function daysLeft(iso: string): number {
    return Math.max(
        0,
        Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000),
    );
}

function lastActive(member: TeamMember, t: (k: string) => string): string {
    const iso = member.last_active_at ?? member.last_login_at;

    if (!iso) {
        return t('workspace.team.never');
    }

    return Date.now() - new Date(iso).getTime() < 5 * 60_000
        ? t('workspace.team.now')
        : formatRelative(iso);
}

/**
 * Members table — Figma 13 Team · Members (33:3290): member (avatar, name + "you", email), role badge, status
 * badge, today's chats, 2FA, last active, row menu. Pending invitations follow as rows with "resend".
 */
export function MembersTable({
    members,
    invitations,
    canManage,
    isOwner,
    viewerRole,
    onAction,
    footer,
}: {
    members: TeamMember[];
    invitations: TeamInvitation[];
    canManage: boolean;
    isOwner: boolean;
    viewerRole: string | null | undefined;
    onAction: (action: MemberAction) => void;
    footer?: React.ReactNode;
}) {
    const t = useT();
    const routes = workspaceRoutes.team;

    const canManageMember = (m: TeamMember) =>
        canManage &&
        !m.is_you &&
        m.role !== 'owner' &&
        (isOwner || (viewerRole === 'admin' && m.role === 'agent'));

    const changeRole = (m: TeamMember, role: TeamRole) =>
        router.patch(
            routes.members.update.url(m.id),
            { role },
            { preserveScroll: true },
        );

    const copy = (email: string | null) => {
        if (email) {
            void navigator.clipboard?.writeText(email);
            toast.success(t('workspace.team.toasts.copied'));
        }
    };

    return (
        <TableContainer>
            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead className="w-[312px] ps-4">
                            {t('workspace.team.columns.member')}
                        </TableHead>
                        <TableHead>
                            {t('workspace.team.columns.role')}
                        </TableHead>
                        <TableHead>
                            {t('workspace.team.columns.status')}
                        </TableHead>
                        <TableHead align="end">
                            {t('workspace.team.columns.chats_today')}
                        </TableHead>
                        <TableHead>
                            {t('workspace.team.columns.two_factor')}
                        </TableHead>
                        <TableHead>
                            {t('workspace.team.columns.last_active')}
                        </TableHead>
                        <TableHead className="w-12 pe-4">
                            <span className="sr-only">
                                {t('workspace.team.columns.actions')}
                            </span>
                        </TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {members.map((m) => (
                        <TableRow key={m.id} className="h-[65px]">
                            <TableCell className="ps-4">
                                <div className="flex items-center gap-3">
                                    <Avatar
                                        name={m.name}
                                        src={m.avatar_url}
                                        size="md"
                                    />
                                    <div className="flex min-w-0 flex-col">
                                        <span className="flex items-center gap-1.5 text-label-lg text-primary">
                                            <span className="truncate">
                                                {m.name}
                                            </span>
                                            {m.is_you ? (
                                                <Badge size="sm">
                                                    {t('workspace.team.you')}
                                                </Badge>
                                            ) : null}
                                        </span>
                                        <span className="truncate text-caption text-secondary">
                                            {m.email}
                                        </span>
                                    </div>
                                </div>
                            </TableCell>
                            <TableCell>
                                <Badge size="sm" tone={ROLE_TONE[m.role]}>
                                    {t(`workspace.team.roles.${m.role}`)}
                                </Badge>
                            </TableCell>
                            <TableCell>
                                <Badge
                                    size="sm"
                                    dot
                                    tone={STATUS_TONE[m.availability]}
                                >
                                    {t(
                                        `workspace.team.availability.${m.availability}`,
                                    )}
                                </Badge>
                            </TableCell>
                            <TableCell align="end" className="tabular">
                                {formatNumber(m.chats_today)}
                            </TableCell>
                            <TableCell>
                                {m.two_factor_enabled ? (
                                    <span className="inline-flex items-center gap-1.5 text-label text-primary">
                                        <ShieldCheck
                                            className="size-4 text-success-text"
                                            aria-hidden
                                        />
                                        {t('workspace.team.two_factor_on')}
                                    </span>
                                ) : (
                                    <span className="inline-flex items-center gap-1.5 text-label text-danger-text">
                                        <TriangleAlert
                                            className="size-4"
                                            aria-hidden
                                        />
                                        {t('workspace.team.two_factor_off')}
                                    </span>
                                )}
                            </TableCell>
                            <TableCell className="text-body-sm text-secondary">
                                {lastActive(m, t)}
                            </TableCell>
                            <TableCell className="pe-4">
                                <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                        <IconButton
                                            size="sm"
                                            variant="ghost"
                                            label={t(
                                                'workspace.team.menu.label',
                                            )}
                                            icon={<MoreHorizontal />}
                                        />
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end">
                                        {canManageMember(m) &&
                                        m.role === 'agent' ? (
                                            <DropdownMenuItem
                                                onSelect={() =>
                                                    changeRole(m, 'admin')
                                                }
                                            >
                                                <UserRoundCog />{' '}
                                                {t(
                                                    'workspace.team.menu.make_admin',
                                                )}
                                            </DropdownMenuItem>
                                        ) : null}
                                        {canManageMember(m) &&
                                        m.role === 'admin' ? (
                                            <DropdownMenuItem
                                                onSelect={() =>
                                                    changeRole(m, 'agent')
                                                }
                                            >
                                                <UserRound />{' '}
                                                {t(
                                                    'workspace.team.menu.make_agent',
                                                )}
                                            </DropdownMenuItem>
                                        ) : null}
                                        {isOwner && !m.is_you ? (
                                            <DropdownMenuItem
                                                onSelect={() =>
                                                    onAction({
                                                        type: 'transfer',
                                                        member: m,
                                                    })
                                                }
                                            >
                                                <Crown />{' '}
                                                {t(
                                                    'workspace.team.menu.transfer',
                                                )}
                                            </DropdownMenuItem>
                                        ) : null}
                                        <DropdownMenuItem
                                            onSelect={() => copy(m.email)}
                                        >
                                            <Copy />{' '}
                                            {t(
                                                'workspace.team.menu.copy_email',
                                            )}
                                        </DropdownMenuItem>
                                        {canManageMember(m) ? (
                                            <>
                                                <DropdownMenuSeparator />
                                                <DropdownMenuItem
                                                    variant="destructive"
                                                    onSelect={() =>
                                                        onAction({
                                                            type: 'remove',
                                                            member: m,
                                                        })
                                                    }
                                                >
                                                    <UserMinus />{' '}
                                                    {t(
                                                        'workspace.team.menu.remove',
                                                    )}
                                                </DropdownMenuItem>
                                            </>
                                        ) : null}
                                        {m.is_you ? (
                                            <>
                                                <DropdownMenuSeparator />
                                                <DropdownMenuItem
                                                    variant="destructive"
                                                    onSelect={() =>
                                                        onAction({
                                                            type: 'leave',
                                                        })
                                                    }
                                                >
                                                    <LogOut />{' '}
                                                    {t(
                                                        'workspace.team.menu.leave',
                                                    )}
                                                </DropdownMenuItem>
                                            </>
                                        ) : null}
                                    </DropdownMenuContent>
                                </DropdownMenu>
                            </TableCell>
                        </TableRow>
                    ))}
                    {invitations.map((inv) => {
                        const expired = inv.status === 'expired';

                        return (
                            <TableRow
                                key={inv.id}
                                className="h-16 bg-subtle hover:bg-subtle"
                            >
                                <TableCell className="ps-4">
                                    <div className="flex items-center gap-3">
                                        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-secondary">
                                            <UserRound
                                                className="size-4"
                                                aria-hidden
                                            />
                                        </span>
                                        <div className="flex min-w-0 flex-col">
                                            <span className="truncate text-label-lg text-primary">
                                                {inv.email}
                                            </span>
                                            <span className="truncate text-caption text-secondary">
                                                {expired
                                                    ? t(
                                                          'workspace.team.invited_by_expired',
                                                          {
                                                              name:
                                                                  inv.inviter
                                                                      ?.name ??
                                                                  '—',
                                                          },
                                                      )
                                                    : t(
                                                          'workspace.team.invited_by',
                                                          {
                                                              name:
                                                                  inv.inviter
                                                                      ?.name ??
                                                                  '—',
                                                              days: daysLeft(
                                                                  inv.expires_at,
                                                              ),
                                                          },
                                                      )}
                                            </span>
                                        </div>
                                    </div>
                                </TableCell>
                                <TableCell className="text-body-sm text-secondary">
                                    {t(`workspace.team.roles.${inv.role}`)}
                                </TableCell>
                                <TableCell>
                                    <Badge
                                        size="sm"
                                        dot
                                        tone={
                                            STATUS_TONE[
                                                expired ? 'expired' : 'invited'
                                            ]
                                        }
                                    >
                                        {t(
                                            `workspace.team.availability.${expired ? 'expired' : 'invited'}`,
                                        )}
                                    </Badge>
                                </TableCell>
                                <TableCell
                                    align="end"
                                    className="text-secondary"
                                >
                                    —
                                </TableCell>
                                <TableCell className="text-secondary">
                                    —
                                </TableCell>
                                <TableCell>
                                    {canManage ? (
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            leadingIcon={<Send />}
                                            onClick={() =>
                                                router.post(
                                                    routes.invitations.resend.url(
                                                        inv.id,
                                                    ),
                                                    {},
                                                    { preserveScroll: true },
                                                )
                                            }
                                        >
                                            {t('workspace.team.resend')}
                                        </Button>
                                    ) : null}
                                </TableCell>
                                <TableCell className="pe-4">
                                    {canManage ? (
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <IconButton
                                                    size="sm"
                                                    variant="ghost"
                                                    label={t(
                                                        'workspace.team.menu.label',
                                                    )}
                                                    icon={<MoreHorizontal />}
                                                />
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent align="end">
                                                <DropdownMenuItem
                                                    onSelect={() =>
                                                        router.post(
                                                            routes.invitations.resend.url(
                                                                inv.id,
                                                            ),
                                                            {},
                                                            {
                                                                preserveScroll: true,
                                                            },
                                                        )
                                                    }
                                                >
                                                    <Send />{' '}
                                                    {t(
                                                        'workspace.team.menu.resend',
                                                    )}
                                                </DropdownMenuItem>
                                                <DropdownMenuItem
                                                    onSelect={() =>
                                                        copy(inv.email)
                                                    }
                                                >
                                                    <Copy />{' '}
                                                    {t(
                                                        'workspace.team.menu.copy_email',
                                                    )}
                                                </DropdownMenuItem>
                                                <DropdownMenuSeparator />
                                                <DropdownMenuItem
                                                    variant="destructive"
                                                    onSelect={() =>
                                                        router.delete(
                                                            routes.invitations.destroy.url(
                                                                inv.id,
                                                            ),
                                                            {
                                                                preserveScroll: true,
                                                            },
                                                        )
                                                    }
                                                >
                                                    <X />{' '}
                                                    {t(
                                                        'workspace.team.menu.revoke',
                                                    )}
                                                </DropdownMenuItem>
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    ) : null}
                                </TableCell>
                            </TableRow>
                        );
                    })}
                </TableBody>
            </Table>
            {footer}
        </TableContainer>
    );
}
