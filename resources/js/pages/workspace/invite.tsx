import { Head, Link, router } from '@inertiajs/react';
import {
    ArrowRight,
    CircleCheck,
    CircleX,
    Clock,
    LogIn,
    TriangleAlert,
    UserPlus,
} from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Avatar, AvatarGroup } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { t as translate, useT } from '@/i18n';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { dashboard, home, logout } from '@/routes';
import invitations from '@/routes/invitations';

type Preview = {
    state:
        | 'valid'
        | 'expired'
        | 'accepted'
        | 'already_member'
        | 'other_account';
    email: string;
    role: 'admin' | 'agent' | 'owner';
    expires_at: string;
    account_exists: boolean;
    inviter: {
        name: string;
        email: string;
        avatar_url: string | null;
        role: string | null;
    } | null;
    workspace: {
        id: string;
        name: string;
        logo_url: string | null;
        business_type: string | null;
        plan: string | null;
        members_count: number;
        members: { name: string; avatar_url: string | null }[];
    };
    current_user: { name: string; email: string } | null;
};

type Props = {
    token: string;
    invitation: Preview | null;
    loginUrl: string;
    registerUrl: string;
};

/**
 * Accept invite — Figma 01 Auth · Accept invite: valid (34:117118), expired (34:117491), already member
 * (34:117576), signed in as another account (34:117702). Guests get sign-in / sign-up links that carry the token.
 */
export default function Invite({
    token,
    invitation,
    loginUrl,
    registerUrl,
}: Props) {
    const t = useT();

    if (!invitation) {
        return (
            <>
                <Head title={t('workspace.invite.page_title')} />
                <EmptyState
                    tone="danger"
                    icon={<CircleX />}
                    title={t('workspace.invite.invalid.title')}
                    description={t('workspace.invite.invalid.body')}
                    actions={
                        <Button asChild variant="secondary">
                            <Link href={home.url()}>
                                {t('workspace.invite.expired.home')}
                            </Link>
                        </Button>
                    }
                />
            </>
        );
    }

    const inv = invitation;
    const days = Math.max(
        0,
        Math.ceil(
            (new Date(inv.expires_at).getTime() - Date.now()) / 86_400_000,
        ),
    );
    const inviterHeader = inv.inviter ? (
        <div className="flex items-center gap-3">
            <Avatar
                name={inv.inviter.name}
                src={inv.inviter.avatar_url}
                size="lg"
            />
            <div className="flex min-w-0 flex-col">
                <p className="text-title text-primary">
                    {t('workspace.invite.invited_you', {
                        name: inv.inviter.name,
                    })}
                </p>
                <p className="truncate text-caption text-secondary">
                    {inv.inviter.email}
                    {inv.inviter.role
                        ? ` · ${t(`workspace.team.roles.${inv.inviter.role}`)}`
                        : ''}
                </p>
            </div>
        </div>
    ) : null;

    return (
        <>
            <Head title={t('workspace.invite.page_title')} />
            {inv.state === 'expired' || inv.state === 'accepted' ? (
                <>
                    {inviterHeader}
                    <EmptyState
                        size="sm"
                        tone="warning"
                        icon={<Clock />}
                        title={t(
                            inv.state === 'expired'
                                ? 'workspace.invite.expired.title'
                                : 'workspace.invite.accepted.title',
                        )}
                        description={
                            inv.state === 'accepted'
                                ? t('workspace.invite.accepted.body', {
                                      email: inv.email,
                                  })
                                : inv.inviter
                                  ? t('workspace.invite.expired.body', {
                                        name: inv.inviter.name,
                                    })
                                  : t('workspace.invite.expired.body_generic')
                        }
                        actions={
                            <Button asChild variant="secondary">
                                <Link
                                    href={
                                        inv.state === 'accepted'
                                            ? loginUrl
                                            : home.url()
                                    }
                                >
                                    {inv.state === 'accepted'
                                        ? t('workspace.invite.sign_in')
                                        : t('workspace.invite.expired.home')}
                                </Link>
                            </Button>
                        }
                    />
                </>
            ) : inv.state === 'already_member' ? (
                <EmptyState
                    tone="success"
                    icon={<CircleCheck />}
                    title={t('workspace.invite.already_member.title', {
                        workspace: inv.workspace.name,
                    })}
                    description={t('workspace.invite.already_member.body')}
                    actions={
                        <Button asChild>
                            <Link href={dashboard.url()}>
                                {t('workspace.invite.already_member.open', {
                                    workspace: inv.workspace.name,
                                })}
                                <ArrowRight />
                            </Link>
                        </Button>
                    }
                />
            ) : inv.state === 'other_account' && inv.current_user ? (
                <>
                    {inviterHeader}
                    <Alert
                        type="warning"
                        icon={
                            <TriangleAlert
                                className="size-5 shrink-0 text-warning-text"
                                aria-hidden
                            />
                        }
                        title={t('workspace.invite.other_account.title')}
                        description={t('workspace.invite.other_account.body', {
                            current: inv.current_user.email,
                            email: inv.email,
                        })}
                    />
                    <AccountRow
                        name={inv.current_user.name}
                        email={inv.current_user.email}
                        tag={t('workspace.invite.other_account.current')}
                    />
                    <AccountRow
                        name={inv.email.split('@')[0]}
                        email={inv.email}
                        tag={t('workspace.invite.other_account.invited')}
                        highlighted
                    />
                    <Button
                        block
                        size="lg"
                        leadingIcon={<LogIn />}
                        onClick={() =>
                            router.post(
                                logout.url(),
                                {},
                                { onSuccess: () => router.visit(loginUrl) },
                            )
                        }
                    >
                        {t('workspace.invite.other_account.switch', {
                            email: inv.email,
                        })}
                    </Button>
                    <Button asChild variant="ghost" block>
                        <Link href={dashboard.url()}>
                            {t('workspace.invite.other_account.stay', {
                                name: inv.current_user.name,
                            })}
                        </Link>
                    </Button>
                </>
            ) : (
                <>
                    {inviterHeader}
                    <h1 className="text-h2 text-primary">
                        {t('workspace.invite.join_title', {
                            workspace: inv.workspace.name,
                        })}
                    </h1>
                    <p className="text-body text-secondary">
                        {t('workspace.invite.join_body')}
                    </p>
                    <div className="flex flex-col gap-3 rounded-lg border border-default p-4">
                        <div className="flex items-center gap-3">
                            <Avatar
                                name={inv.workspace.name}
                                src={inv.workspace.logo_url}
                                size="lg"
                                shape="square"
                            />
                            <div className="flex min-w-0 flex-1 flex-col">
                                <span className="truncate text-title text-primary">
                                    {inv.workspace.name}
                                </span>
                                {inv.workspace.business_type ? (
                                    <span className="text-caption text-secondary">
                                        {t(
                                            `workspace.onboarding.business.types.${inv.workspace.business_type}`,
                                        )}
                                    </span>
                                ) : null}
                            </div>
                            {inv.workspace.plan ? (
                                <Badge
                                    size="sm"
                                    tone="brand"
                                    className="capitalize"
                                >
                                    {inv.workspace.plan}
                                </Badge>
                            ) : null}
                        </div>
                        {inv.workspace.members.length ? (
                            <div className="flex items-center gap-3">
                                <AvatarGroup
                                    size="sm"
                                    max={3}
                                    people={inv.workspace.members.map((m) => ({
                                        name: m.name,
                                        src: m.avatar_url,
                                    }))}
                                    formatCount={(n) => `+${formatNumber(n)}`}
                                />
                                <span className="text-caption text-secondary">
                                    {t('workspace.invite.members', {
                                        names: inv.workspace.members
                                            .slice(0, 2)
                                            .map((m) => m.name.split(' ')[0])
                                            .join(', '),
                                        count: Math.max(
                                            0,
                                            inv.workspace.members_count - 2,
                                        ),
                                    })}
                                </span>
                            </div>
                        ) : null}
                    </div>
                    <div className="flex flex-col gap-2 rounded-lg bg-subtle p-4">
                        <p className="flex items-center gap-2 text-body-sm text-secondary">
                            {t('workspace.invite.your_role')}
                            <Badge size="sm" tone="info">
                                {t(`workspace.team.roles.${inv.role}`)}
                            </Badge>
                        </p>
                        {inv.role !== 'owner' ? (
                            <ul className="flex flex-col gap-1.5">
                                {[1, 2].map((i) => (
                                    <li
                                        key={i}
                                        className="flex items-center gap-2 text-body-sm text-primary"
                                    >
                                        <CircleCheck
                                            className="size-4 shrink-0 text-success-text"
                                            aria-hidden
                                        />
                                        {t(
                                            `workspace.invite.can.${inv.role}_${i}`,
                                        )}
                                    </li>
                                ))}
                                <li className="flex items-center gap-2 text-body-sm text-secondary">
                                    <CircleX
                                        className="size-4 shrink-0 text-tertiary"
                                        aria-hidden
                                    />
                                    {t(`workspace.invite.cannot.${inv.role}`)}
                                </li>
                            </ul>
                        ) : null}
                    </div>
                    {inv.current_user ? (
                        <Button
                            block
                            size="lg"
                            trailingIcon={<ArrowRight />}
                            onClick={() =>
                                router.post(invitations.accept.url(token))
                            }
                        >
                            {t('workspace.invite.accept')}
                        </Button>
                    ) : (
                        <div className="flex flex-col gap-2">
                            <p className="text-body-sm text-secondary">
                                {t('workspace.invite.guest_prompt', {
                                    email: inv.email,
                                })}
                            </p>
                            <Button asChild block size="lg">
                                <Link
                                    href={
                                        inv.account_exists
                                            ? loginUrl
                                            : registerUrl
                                    }
                                >
                                    {inv.account_exists ? (
                                        <LogIn />
                                    ) : (
                                        <UserPlus />
                                    )}
                                    {inv.account_exists
                                        ? t('workspace.invite.sign_in')
                                        : t('workspace.invite.create_account')}
                                </Link>
                            </Button>
                        </div>
                    )}
                    <div className="flex items-center justify-between text-caption text-secondary">
                        <span className="flex items-center gap-1.5">
                            <Clock className="size-4" aria-hidden />
                            {days > 0
                                ? t('workspace.invite.expires', { days })
                                : t('workspace.invite.expires_today')}
                        </span>
                        {inv.current_user ? (
                            <button
                                type="button"
                                className="rounded-xs text-secondary outline-none hover:text-primary hover:underline focus-visible:shadow-focus"
                                onClick={() =>
                                    router.post(invitations.decline.url(token))
                                }
                            >
                                {t('workspace.invite.decline')}
                            </button>
                        ) : null}
                    </div>
                </>
            )}
        </>
    );
}

function AccountRow({
    name,
    email,
    tag,
    highlighted,
}: {
    name: string;
    email: string;
    tag: string;
    highlighted?: boolean;
}) {
    return (
        <div
            className={cn(
                'flex items-center gap-3 rounded-lg border p-4',
                highlighted ? 'border-focus bg-brand-subtle' : 'border-default',
            )}
        >
            <Avatar name={name} size="sm" />
            <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-label-lg text-primary">
                    {name}
                </span>
                <span className="truncate text-caption text-secondary">
                    {email}
                </span>
            </div>
            <Badge size="sm" tone={highlighted ? 'brand' : 'neutral'}>
                {tag}
            </Badge>
        </div>
    );
}

Invite.layout = (props: Props) => ({
    aside: props.invitation?.current_user
        ? {
              text: translate('workspace.invite.signed_in_as', {
                  email: props.invitation.current_user.email,
              }),
              linkLabel: translate('workspace.invite.log_out'),
              href: logout.url(),
              method: 'post' as const,
          }
        : null,
});
