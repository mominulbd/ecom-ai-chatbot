import { Head, router } from '@inertiajs/react';
import { Check, Copy, Loader, Shield } from 'lucide-react';
import * as React from 'react';
import {
    AdminAccessDetails,
    AdminAccessScreen,
    noAdminShell,
} from '@/components/workspace/admin/access-screen';
import { Button } from '@/components/ui/button';

type Props = {
    ip: string | null;
    request_id: string;
    time: string;
};

/**
 * Admin / Sign in / IP not allowed — Figma 33:8058. Shown by EnsureAdminSecurity (403) when ADMIN_IP_ALLOWLIST is
 * set and the request IP is not on it. The attempt is audited (`admin.access_ip_blocked`).
 */
export default function AdminIpNotAllowed({ ip, request_id, time }: Props) {
    const [retrying, setRetrying] = React.useState(false);
    const [copied, setCopied] = React.useState(false);
    const when = new Date(time).toLocaleString('en-GB', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
    });

    const retry = () => {
        setRetrying(true);
        router.reload({ onFinish: () => setRetrying(false) });
    };

    const copy = async () => {
        const text = [
            'Admin console: IP not on the allowlist',
            `Your IP: ${ip ?? 'unknown'}`,
            `Time: ${time}`,
            `Request ID: ${request_id}`,
        ].join('\n');

        try {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 2000);
        } catch {
            setCopied(false);
        }
    };

    return (
        <>
            <Head title="Network not allowed · Admin" />
            <AdminAccessScreen
                tone="danger"
                icon={<Shield />}
                title="This network is not on the admin allowlist"
                description="Admin sign-in is only allowed from approved office and VPN IPs. Connect to the company VPN, or ask a Super Admin to add this IP. The attempt has been logged."
                ip={ip}
            >
                <AdminAccessDetails
                    rows={[
                        { label: 'Your IP', value: ip ?? 'Unknown' },
                        { label: 'Time', value: when },
                        { label: 'Request ID', value: request_id },
                    ]}
                />
                <div className="flex flex-wrap items-start gap-2">
                    <Button
                        variant="secondary"
                        leadingIcon={
                            <Loader
                                className={retrying ? 'animate-spin' : ''}
                            />
                        }
                        disabled={retrying}
                        onClick={retry}
                    >
                        Retry
                    </Button>
                    <Button
                        variant="ghost"
                        leadingIcon={copied ? <Check /> : <Copy />}
                        onClick={copy}
                        aria-live="polite"
                    >
                        {copied ? 'Copied' : 'Copy details'}
                    </Button>
                </div>
            </AdminAccessScreen>
        </>
    );
}

AdminIpNotAllowed.layout = noAdminShell;
