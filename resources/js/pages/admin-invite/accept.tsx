import { Head, Link, router, useForm } from '@inertiajs/react';
import {
    CircleCheck,
    CircleX,
    Clock,
    LogIn,
    ShieldCheck,
    TriangleAlert,
    Users,
} from 'lucide-react';
import type * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { Input, PasswordInput } from '@/components/ui/input';
import AuthLayout from '@/layouts/auth-layout';
import { home } from '@/routes';

type State =
    | 'valid'
    | 'sign_in'
    | 'other_account'
    | 'expired'
    | 'accepted'
    | 'invalid';

type Props = {
    token: string;
    state: State;
    invitation: {
        email: string;
        role: string;
        role_label: string;
        inviter: string | null;
        expires_at: string;
    } | null;
    current_user: { name: string; email: string } | null;
    loginUrl: string;
    acceptUrl: string;
    logoutUrl: string;
};

/**
 * Accept an admin console invite (`/admin-invite/{token}`, English-only like the console). Guests create an
 * account (email verified by the link); signed-in users with the invited email just confirm. 2FA setup follows
 * on the first admin page.
 */
export default function AcceptAdminInvite({
    state,
    invitation,
    current_user,
    loginUrl,
    acceptUrl,
    logoutUrl,
}: Props) {
    if (state === 'invalid' || !invitation) {
        return (
            <Shell>
                <EmptyState
                    tone="danger"
                    icon={<CircleX />}
                    title="This invite link is not valid"
                    description="It may have been canceled or replaced by a newer invite. Ask a Super Admin to send a new one."
                    actions={
                        <Button asChild variant="secondary">
                            <Link href={home.url()}>Go to home page</Link>
                        </Button>
                    }
                />
            </Shell>
        );
    }

    if (state === 'expired' || state === 'accepted') {
        return (
            <Shell>
                <EmptyState
                    tone="warning"
                    icon={state === 'expired' ? <Clock /> : <CircleCheck />}
                    title={
                        state === 'expired'
                            ? 'This invite has expired'
                            : 'This invite was already accepted'
                    }
                    description={
                        state === 'expired'
                            ? `Invite links work for 7 days. Ask ${invitation.inviter ?? 'a Super Admin'} to resend it.`
                            : `${invitation.email} already joined the admin console. Sign in to continue.`
                    }
                    actions={
                        <Button asChild variant="secondary">
                            <a href={loginUrl}>Sign in</a>
                        </Button>
                    }
                />
            </Shell>
        );
    }

    return (
        <Shell>
            <div className="flex items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-subtle text-brand-text">
                    <Users className="size-5" aria-hidden />
                </span>
                <div className="flex min-w-0 flex-col gap-1">
                    <h1 className="text-h3 text-primary">
                        Join the admin console
                    </h1>
                    <p className="text-body-sm text-secondary">
                        {invitation.inviter ?? 'A Super Admin'} invited{' '}
                        <span className="text-primary">{invitation.email}</span>{' '}
                        as
                    </p>
                    <span>
                        <Badge tone="brand" size="sm">
                            {invitation.role_label}
                        </Badge>
                    </span>
                </div>
            </div>

            <div className="flex items-start gap-2 rounded-md bg-subtle p-3 text-body-sm text-secondary">
                <ShieldCheck
                    className="mt-0.5 size-4 shrink-0 text-success-text"
                    aria-hidden
                />
                You must set up two-factor authentication before your first
                access. Every admin action is audited.
            </div>

            {state === 'valid' && current_user ? (
                <ConfirmAccept acceptUrl={acceptUrl} user={current_user} />
            ) : null}

            {state === 'valid' && !current_user ? (
                <CreateAccount acceptUrl={acceptUrl} email={invitation.email} />
            ) : null}

            {state === 'sign_in' ? (
                <div className="flex flex-col gap-3">
                    <p className="text-body-sm text-secondary">
                        An account for {invitation.email} already exists. Sign
                        in and you will come back here to accept.
                    </p>
                    <Button asChild block leadingIcon={<LogIn />}>
                        <a href={loginUrl}>Sign in to accept</a>
                    </Button>
                </div>
            ) : null}

            {state === 'other_account' && current_user ? (
                <div className="flex flex-col gap-3">
                    <div className="flex items-start gap-2 rounded-md bg-warning-subtle p-3 text-body-sm text-primary">
                        <TriangleAlert
                            className="mt-0.5 size-4 shrink-0 text-warning-text"
                            aria-hidden
                        />
                        You are signed in as {current_user.email}. This invite
                        is for {invitation.email}.
                    </div>
                    <Button
                        block
                        variant="secondary"
                        onClick={() => router.post(logoutUrl)}
                    >
                        Sign out and switch account
                    </Button>
                </div>
            ) : null}
        </Shell>
    );
}

AcceptAdminInvite.layout = (page: React.ReactNode) => (
    <AuthLayout>{page}</AuthLayout>
);

function Shell({ children }: { children: React.ReactNode }) {
    return (
        <div lang="en" className="flex flex-col gap-6">
            <Head title="Admin console invite" />
            {children}
        </div>
    );
}

function ConfirmAccept({
    acceptUrl,
    user,
}: {
    acceptUrl: string;
    user: { name: string; email: string };
}) {
    const form = useForm({});

    return (
        <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
                e.preventDefault();
                form.post(acceptUrl);
            }}
        >
            <p className="text-body-sm text-secondary">
                Signed in as <span className="text-primary">{user.name}</span> ·{' '}
                {user.email}
            </p>
            <Button type="submit" block loading={form.processing}>
                Accept invite
            </Button>
        </form>
    );
}

function CreateAccount({
    acceptUrl,
    email,
}: {
    acceptUrl: string;
    email: string;
}) {
    const form = useForm({
        name: '',
        password: '',
        password_confirmation: '',
    });

    return (
        <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
                e.preventDefault();
                form.post(acceptUrl, {
                    onFinish: () =>
                        form.reset('password', 'password_confirmation'),
                });
            }}
        >
            <Field label="Work email">
                <Input value={email} readOnly disabled />
            </Field>
            <Field label="Full name" error={form.errors.name}>
                <Input
                    value={form.data.name}
                    onChange={(e) => form.setData('name', e.target.value)}
                    autoComplete="name"
                    invalid={!!form.errors.name}
                    required
                />
            </Field>
            <Field
                label="Password"
                hint="At least 12 characters"
                error={form.errors.password}
            >
                <PasswordInput
                    value={form.data.password}
                    onChange={(e) => form.setData('password', e.target.value)}
                    autoComplete="new-password"
                    invalid={!!form.errors.password}
                    required
                />
            </Field>
            <Field label="Confirm password">
                <PasswordInput
                    value={form.data.password_confirmation}
                    onChange={(e) =>
                        form.setData('password_confirmation', e.target.value)
                    }
                    autoComplete="new-password"
                    required
                />
            </Field>
            <Button
                type="submit"
                block
                loading={form.processing}
                disabled={
                    !form.data.name.trim() || form.data.password.length < 12
                }
            >
                Create account and accept
            </Button>
        </form>
    );
}
