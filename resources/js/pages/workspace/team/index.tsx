import { Deferred, Head, Link, router, usePage } from '@inertiajs/react';
import {
    Clock3,
    MessageCircle,
    Play,
    Plus,
    ShieldAlert,
    ShieldCheck,
    Sparkles,
    UsersRound,
} from 'lucide-react';
import * as React from 'react';
import { ConfirmDialog } from '@/components/workspace/team/confirm-dialog';
import { InviteDialog } from '@/components/workspace/team/invite-dialog';
import { MembersTable } from '@/components/workspace/team/members-table';
import type { MemberAction } from '@/components/workspace/team/members-table';
import { RoleMatrix } from '@/components/workspace/team/role-matrix';
import { TransferDialog } from '@/components/workspace/team/transfer-dialog';
import type {
    TeamInvitation,
    TeamMember,
    TeamSummary,
} from '@/components/workspace/team/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { KpiCard } from '@/components/ui/kpi-card';
import { PageHeader } from '@/components/ui/page-header';
import { Progress } from '@/components/ui/progress';
import { SearchInput } from '@/components/ui/search-input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { SkeletonListItem } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { t as translate, useT } from '@/i18n';
import { formatNumber, formatRelative } from '@/lib/format';
import workspaceRoutes from '@/routes/workspace';
import { edit as editSecurity } from '@/routes/security';
import type { SharedProps } from '@/types';

type AuditEntry = {
    id: string;
    action: string;
    actor: string | null;
    meta: Record<string, unknown>;
    created_at: string | null;
};

type Props = {
    members: { data: TeamMember[] } | TeamMember[];
    invitations: { data: TeamInvitation[] } | TeamInvitation[];
    summary: TeamSummary;
    can: { manage: boolean; owner: boolean };
    audit?: AuditEntry[];
};

const list = <T,>(v: { data: T[] } | T[]): T[] =>
    Array.isArray(v) ? v : v.data;

/**
 * Team — Figma 13 Team · Members (33:3290), empty (33:17244), invite modal (33:44004),
 * roles & permissions (33:57690). Availability / auto-assignment / groups tabs are L2 and not built.
 */
export default function TeamIndex(props: Props) {
    const t = useT();
    const { workspace } = usePage<SharedProps>().props;
    const members = list(props.members);
    const invitations = list(props.invitations);
    const { summary, can } = props;

    const [inviteOpen, setInviteOpen] = React.useState(false);
    const [action, setAction] = React.useState<MemberAction | null>(null);
    const [processing, setProcessing] = React.useState(false);
    const [query, setQuery] = React.useState('');
    const [role, setRole] = React.useState('all');
    const [status, setStatus] = React.useState('all');
    const [tab, setTab] = React.useState('members');

    const q = query.trim().toLowerCase();
    const matches = (name: string | null, email: string | null) =>
        !q || `${name ?? ''} ${email ?? ''}`.toLowerCase().includes(q);
    const shownMembers = members.filter(
        (m) =>
            matches(m.name, m.email) &&
            (role === 'all' || m.role === role) &&
            (status === 'all' || m.availability === status),
    );
    const shownInvites = invitations.filter(
        (i) =>
            matches(null, i.email) &&
            (role === 'all' || i.role === role) &&
            (status === 'all' || status === 'invited'),
    );
    const total = members.length + invitations.length;
    const used = summary.members + summary.pending_invitations;
    const freeSeats = summary.seat_limit - used;
    const onlyOwner = members.length === 1 && invitations.length === 0;

    const run = (method: 'delete' | 'post', url: string) => {
        setProcessing(true);
        router.visit(url, {
            method,
            preserveScroll: true,
            onFinish: () => setProcessing(false),
            onSuccess: () => setAction(null),
        });
    };

    return (
        <>
            <Head title={t('workspace.team.title')} />
            <PageHeader
                title={t('workspace.team.title')}
                description={t('workspace.team.description')}
                actions={
                    <>
                        <Button
                            variant="secondary"
                            leadingIcon={<ShieldCheck />}
                            onClick={() => setTab('roles')}
                        >
                            {t('workspace.team.roles_button')}
                        </Button>
                        {can.manage ? (
                            <Button
                                leadingIcon={<Plus />}
                                onClick={() => setInviteOpen(true)}
                                disabled={freeSeats <= 0}
                            >
                                {t('workspace.team.invite_button')}
                            </Button>
                        ) : null}
                    </>
                }
            />

            <Tabs value={tab} onValueChange={setTab}>
                <TabsList className="scrollbar-none overflow-x-auto">
                    <TabsTrigger value="members" count={formatNumber(total)}>
                        {t('workspace.team.tabs.members')}
                    </TabsTrigger>
                    <TabsTrigger value="roles">
                        {t('workspace.team.tabs.roles')}
                    </TabsTrigger>
                    {can.manage ? (
                        <TabsTrigger value="audit">
                            {t('workspace.team.tabs.audit')}
                        </TabsTrigger>
                    ) : null}
                </TabsList>

                <TabsContent
                    value="members"
                    className="flex flex-col gap-6 pt-6"
                >
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                        <Card className="flex flex-col gap-3 p-5">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-body-sm text-secondary">
                                    {t('workspace.team.summary.seats')}
                                </span>
                                {workspace?.plan ? (
                                    <Badge
                                        size="sm"
                                        tone="brand"
                                        className="capitalize"
                                    >
                                        {String(workspace.plan)}
                                    </Badge>
                                ) : null}
                            </div>
                            <p className="flex items-baseline gap-1">
                                <span className="text-h2 text-primary tabular">
                                    {formatNumber(used)}
                                </span>
                                <span className="text-body-sm text-secondary">
                                    {t('workspace.team.summary.seats_of', {
                                        limit: summary.seat_limit,
                                    })}
                                </span>
                            </p>
                            <Progress
                                value={
                                    (used / Math.max(1, summary.seat_limit)) *
                                    100
                                }
                                tone={freeSeats <= 0 ? 'danger' : 'brand'}
                            />
                            <p className="text-caption text-secondary">
                                {t('workspace.team.summary.seats_note', {
                                    pending: summary.pending_invitations,
                                })}
                            </p>
                        </Card>
                        <KpiCard
                            label={t('workspace.team.summary.online')}
                            value={`${formatNumber(summary.online)} / ${formatNumber(summary.members)}`}
                            icon={<UsersRound />}
                            comparison={t('workspace.team.summary.online_hint')}
                        />
                        <KpiCard
                            label={t('workspace.team.summary.waiting')}
                            value={formatNumber(summary.waiting_human)}
                            icon={<MessageCircle />}
                            comparison={t(
                                'workspace.team.summary.waiting_hint',
                            )}
                        />
                        <KpiCard
                            label={t('workspace.team.summary.two_factor')}
                            value={formatNumber(summary.two_factor_off)}
                            icon={<ShieldAlert />}
                            iconTone={
                                summary.two_factor_off > 0
                                    ? 'warning'
                                    : 'success'
                            }
                            comparison={t(
                                'workspace.team.summary.two_factor_hint',
                            )}
                        />
                    </div>

                    {onlyOwner && can.manage ? (
                        <Card className="p-0">
                            <EmptyState
                                className="py-14"
                                tone="brand"
                                icon={<UsersRound />}
                                title={t('workspace.team.empty.title')}
                                description={t(
                                    'workspace.team.empty.description',
                                )}
                                actions={
                                    <Button
                                        leadingIcon={<Plus />}
                                        onClick={() => setInviteOpen(true)}
                                    >
                                        {t('workspace.team.invite_button')}
                                    </Button>
                                }
                            />
                        </Card>
                    ) : (
                        <>
                            <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                                <SearchInput
                                    containerClassName="lg:w-[360px]"
                                    value={query}
                                    onChange={(e) => setQuery(e.target.value)}
                                    onClear={() => setQuery('')}
                                    placeholder={t(
                                        'workspace.team.filters.search',
                                    )}
                                    aria-label={t(
                                        'workspace.team.filters.search',
                                    )}
                                />
                                <Select value={role} onValueChange={setRole}>
                                    <SelectTrigger
                                        className="lg:w-[180px]"
                                        aria-label={t(
                                            'workspace.team.columns.role',
                                        )}
                                    >
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">
                                            {t(
                                                'workspace.team.filters.all_roles',
                                            )}
                                        </SelectItem>
                                        {(
                                            ['owner', 'admin', 'agent'] as const
                                        ).map((r) => (
                                            <SelectItem key={r} value={r}>
                                                {t(`workspace.team.roles.${r}`)}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <Select
                                    value={status}
                                    onValueChange={setStatus}
                                >
                                    <SelectTrigger
                                        className="lg:w-[180px]"
                                        aria-label={t(
                                            'workspace.team.columns.status',
                                        )}
                                    >
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">
                                            {t(
                                                'workspace.team.filters.all_statuses',
                                            )}
                                        </SelectItem>
                                        {(
                                            [
                                                'online',
                                                'away',
                                                'offline',
                                                'invited',
                                            ] as const
                                        ).map((s) => (
                                            <SelectItem key={s} value={s}>
                                                {t(
                                                    `workspace.team.availability.${s}`,
                                                )}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <span className="text-body-sm text-secondary lg:ms-auto">
                                    {t('workspace.team.filters.showing', {
                                        shown:
                                            shownMembers.length +
                                            shownInvites.length,
                                        total,
                                    })}
                                </span>
                            </div>
                            <MembersTable
                                members={shownMembers}
                                invitations={can.manage ? shownInvites : []}
                                canManage={can.manage}
                                isOwner={can.owner}
                                viewerRole={workspace?.role}
                                onAction={setAction}
                                footer={
                                    <div className="flex flex-col gap-1 border-t border-default px-4 py-3 text-caption text-secondary sm:flex-row sm:justify-between">
                                        <span>
                                            {t('workspace.team.footer_owner')}
                                        </span>
                                        <span>
                                            {t('workspace.team.footer_seats', {
                                                members: summary.members,
                                                pending:
                                                    summary.pending_invitations,
                                                limit: summary.seat_limit,
                                            })}
                                        </span>
                                    </div>
                                }
                            />
                        </>
                    )}

                    <div className="grid gap-4 md:grid-cols-2">
                        {summary.two_factor_off > 0 ? (
                            <GuidanceCard
                                tone="ai"
                                icon={<Sparkles />}
                                title={t(
                                    'workspace.team.guidance.two_factor_title',
                                    { count: summary.two_factor_off },
                                )}
                                body={t(
                                    'workspace.team.guidance.two_factor_body',
                                )}
                                cta={t(
                                    'workspace.team.guidance.two_factor_cta',
                                )}
                                href={editSecurity.url()}
                            />
                        ) : null}
                        <GuidanceCard
                            tone="brand"
                            icon={<Play />}
                            title={t('workspace.team.guidance.video_title')}
                            body={t('workspace.team.guidance.video_body')}
                            cta={t('workspace.team.guidance.video_cta')}
                            href={
                                workspaceRoutes.tutorials?.index?.url?.() ??
                                '/tutorials'
                            }
                        />
                    </div>
                </TabsContent>

                <TabsContent value="roles" className="pt-6">
                    <RoleMatrix />
                </TabsContent>

                {can.manage ? (
                    <TabsContent value="audit" className="pt-6">
                        <Card className="p-0">
                            <Deferred
                                data="audit"
                                fallback={
                                    <div className="flex flex-col gap-1 p-4">
                                        <SkeletonListItem />
                                        <SkeletonListItem />
                                        <SkeletonListItem />
                                    </div>
                                }
                            >
                                <AuditList entries={props.audit ?? []} />
                            </Deferred>
                        </Card>
                    </TabsContent>
                ) : null}
            </Tabs>

            {can.manage ? (
                <InviteDialog
                    open={inviteOpen}
                    onOpenChange={setInviteOpen}
                    workspaceName={workspace?.name ?? ''}
                    freeSeats={freeSeats}
                />
            ) : null}

            <ConfirmDialog
                open={action?.type === 'remove'}
                onOpenChange={(o) => !o && setAction(null)}
                title={t('workspace.team.remove_dialog.title', {
                    name:
                        action?.type === 'remove'
                            ? (action.member.name ?? '')
                            : '',
                })}
                body={t('workspace.team.remove_dialog.body')}
                confirmLabel={t('workspace.team.remove_dialog.confirm')}
                cancelLabel={t('workspace.team.invite.cancel')}
                processing={processing}
                onConfirm={() =>
                    action?.type === 'remove' &&
                    run(
                        'delete',
                        workspaceRoutes.team.members.destroy.url(
                            action.member.id,
                        ),
                    )
                }
            />
            <ConfirmDialog
                open={action?.type === 'leave'}
                onOpenChange={(o) => !o && setAction(null)}
                title={t('workspace.team.leave_dialog.title', {
                    workspace: workspace?.name ?? '',
                })}
                body={
                    can.owner
                        ? t('workspace.team.leave_dialog.owner')
                        : t('workspace.team.leave_dialog.body')
                }
                confirmLabel={t('workspace.team.leave_dialog.confirm')}
                cancelLabel={t('workspace.team.invite.cancel')}
                processing={processing}
                onConfirm={
                    can.owner
                        ? undefined
                        : () => run('post', workspaceRoutes.team.leave.url())
                }
            />
            {can.owner ? (
                <TransferDialog
                    open={action?.type === 'transfer'}
                    onOpenChange={(o) => !o && setAction(null)}
                    members={members}
                    workspaceName={workspace?.name ?? ''}
                    initialMemberId={
                        action?.type === 'transfer'
                            ? action.member.id
                            : undefined
                    }
                />
            ) : null}
        </>
    );
}

function GuidanceCard({
    tone,
    icon,
    title,
    body,
    cta,
    href,
}: {
    tone: 'ai' | 'brand';
    icon: React.ReactNode;
    title: string;
    body: string;
    cta: string;
    href: string;
}) {
    return (
        <div
            className={
                tone === 'ai'
                    ? 'flex gap-3 rounded-lg bg-accent-subtle p-4'
                    : 'flex gap-3 rounded-lg bg-brand-subtle p-4'
            }
        >
            <span
                className={
                    tone === 'ai'
                        ? 'text-accent-text [&_svg]:size-[18px]'
                        : 'text-brand-text [&_svg]:size-[18px]'
                }
                aria-hidden
            >
                {icon}
            </span>
            <div className="flex flex-col gap-1">
                <p
                    className={
                        tone === 'ai'
                            ? 'text-label-lg text-accent-text'
                            : 'text-label-lg text-brand-text'
                    }
                >
                    {title}
                </p>
                <p className="text-body-sm text-primary">{body}</p>
                <Link
                    href={href}
                    className="w-fit rounded-xs text-label text-link outline-none hover:underline focus-visible:shadow-focus"
                >
                    {cta}
                </Link>
            </div>
        </div>
    );
}

function AuditList({ entries }: { entries: AuditEntry[] }) {
    const t = useT();

    if (entries.length === 0) {
        return (
            <EmptyState
                size="sm"
                className="py-12"
                icon={<Clock3 />}
                title={t('workspace.team.audit.empty')}
            />
        );
    }

    return (
        <ul className="divide-y divide-[var(--border-subtle)]">
            {entries.map((e) => {
                const meta = e.meta as Record<string, string>;
                const params = {
                    email: meta.email ?? '',
                    role: meta.role
                        ? t(`workspace.team.roles.${meta.role}`)
                        : '',
                    from: meta.from
                        ? t(`workspace.team.roles.${meta.from}`)
                        : '',
                    to: meta.to ? t(`workspace.team.roles.${meta.to}`) : '',
                };

                return (
                    <li
                        key={e.id}
                        className="flex items-start justify-between gap-4 px-4 py-3"
                    >
                        <p className="text-body-sm text-primary">
                            <span className="text-label-lg">
                                {e.actor ?? t('workspace.team.audit.system')}
                            </span>{' '}
                            {t(
                                `workspace.team.audit.actions.${e.action}`,
                                params,
                            )}
                        </p>
                        {e.created_at ? (
                            <time className="shrink-0 text-caption text-tertiary">
                                {formatRelative(e.created_at)}
                            </time>
                        ) : null}
                    </li>
                );
            })}
        </ul>
    );
}

TeamIndex.layout = () => ({
    breadcrumbs: [
        { title: translate('core.nav.settings'), href: '/settings' },
        {
            title: translate('workspace.team.title'),
            href: workspaceRoutes.team.index.url(),
        },
    ],
});
