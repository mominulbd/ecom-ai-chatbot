import { Head, Link } from '@inertiajs/react';
import { Clock } from 'lucide-react';
import {
    AdminAccessScreen,
    noAdminShell,
} from '@/components/workspace/admin/access-screen';
import { buttonVariants } from '@/components/ui/button';
import { login } from '@/routes';

type Props = {
    ip: string | null;
    session_hours: number;
};

/**
 * Admin / Sign in / Session expired — Figma 33:8082. EnsureAdminSecurity signs the session out after
 * `admin.session_hours` (8 h) from the first admin page and shows this page (401).
 */
export default function AdminSessionExpired({ ip, session_hours }: Props) {
    const hours = Number.isInteger(session_hours)
        ? `${session_hours} hours`
        : `${session_hours.toFixed(1)} hours`;

    return (
        <>
            <Head title="Session expired · Admin" />
            <AdminAccessScreen
                tone="warning"
                icon={<Clock />}
                title="Your admin session expired"
                description={`Admin sessions last ${hours}. Sign in again with 2FA to continue — unsaved drafts were kept.`}
                ip={ip}
            >
                <Link
                    href={login.url()}
                    className={buttonVariants({ size: 'lg', block: true })}
                >
                    Sign in again
                </Link>
            </AdminAccessScreen>
        </>
    );
}

AdminSessionExpired.layout = noAdminShell;
