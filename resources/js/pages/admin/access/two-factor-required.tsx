import { Head, Link } from '@inertiajs/react';
import { KeyRound, ShieldCheck, Smartphone, Undo2 } from 'lucide-react';
import type * as React from 'react';
import {
    AdminAccessScreen,
    noAdminShell,
} from '@/components/workspace/admin/access-screen';
import { Button, buttonVariants } from '@/components/ui/button';
import { logout } from '@/routes';
import { edit as securityEdit } from '@/routes/security';

type Props = {
    ip: string | null;
    email: string;
};

const STEPS: { icon: React.ReactNode; title: string; text: string }[] = [
    {
        icon: <Smartphone />,
        title: 'Install an authenticator app',
        text: 'Google Authenticator, 1Password, Authy or any TOTP app.',
    },
    {
        icon: <KeyRound />,
        title: 'Turn on 2FA in Security',
        text: 'Scan the QR code, enter the 6-digit code and save your recovery codes.',
    },
    {
        icon: <Undo2 />,
        title: 'Come back to the console',
        text: 'Admin pages open as soon as 2FA is confirmed.',
    },
];

/**
 * Admin access gate (Figma 19 Access, same card as 33:8058 / 33:8082): a platform admin without confirmed 2FA
 * sees this page (403) on every /admin URL until 2FA is set up in Settings → Security (Fortify).
 */
export default function AdminTwoFactorRequired({ ip, email }: Props) {
    return (
        <>
            <Head title="Set up 2FA · Admin" />
            <AdminAccessScreen
                tone="brand"
                icon={<ShieldCheck />}
                title="Set up two-factor authentication"
                description={
                    <>
                        2FA is mandatory for every admin. Turn it on for{' '}
                        <span className="font-medium text-primary">
                            {email}
                        </span>{' '}
                        before you open the admin console.
                    </>
                }
                ip={ip}
            >
                <ol className="flex flex-col gap-3 rounded-md bg-subtle p-4">
                    {STEPS.map((step, index) => (
                        <li key={step.title} className="flex items-start gap-3">
                            <span
                                aria-hidden
                                className="flex size-8 shrink-0 items-center justify-center rounded-full bg-surface text-brand-text shadow-xs [&_svg]:size-4"
                            >
                                {step.icon}
                            </span>
                            <span className="flex min-w-0 flex-col">
                                <span className="text-label text-primary">
                                    <span className="text-tertiary tabular">
                                        {index + 1}.
                                    </span>{' '}
                                    {step.title}
                                </span>
                                <span className="text-caption text-secondary">
                                    {step.text}
                                </span>
                            </span>
                        </li>
                    ))}
                </ol>
                <div className="flex flex-col gap-2">
                    <Link
                        href={securityEdit.url()}
                        className={buttonVariants({ size: 'lg', block: true })}
                    >
                        Set up 2FA
                    </Link>
                    <Button asChild variant="ghost" block>
                        <Link href={logout.url()} method="post" as="button">
                            Sign out
                        </Link>
                    </Button>
                </div>
            </AdminAccessScreen>
        </>
    );
}

AdminTwoFactorRequired.layout = noAdminShell;
