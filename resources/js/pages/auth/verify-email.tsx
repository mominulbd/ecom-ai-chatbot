import { Form, Head } from '@inertiajs/react';
import { Mail, MailCheck } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { buttonVariants } from '@/components/ui/button';
import { t as translate, useT } from '@/i18n';
import { formatClock } from '@/lib/format';
import { cn } from '@/lib/utils';
import { AuthHeader, useCountdown } from '@/layouts/auth/parts';
import { logout } from '@/routes';
import { send } from '@/routes/verification';
import { usePage } from '@inertiajs/react';

/**
 * Verify email — Figma 01 Auth 33:33285. The design shows a 6-digit code; Fortify verifies with a signed
 * link, so this screen keeps the Figma layout and copy but asks the user to click the emailed link.
 */
export default function VerifyEmail({ status }: { status?: string }) {
    const t = useT();
    const email = usePage().props.auth.user?.email;
    const justSent = status === 'verification-link-sent';
    const { left, restart } = useCountdown(45, justSent);

    return (
        <>
            <Head title={t('core.auth.verify.title')} />
            <AuthHeader
                icon={<MailCheck />}
                title={t('core.auth.verify.title')}
                description={
                    email
                        ? t('core.auth.verify.subtitle', { email })
                        : t('core.auth.verify.subtitle_generic')
                }
            />
            {justSent ? (
                <Alert type="success" title={t('core.auth.verify.sent')} />
            ) : null}
            <a
                href="https://mail.google.com"
                target="_blank"
                rel="noreferrer"
                className={cn(
                    buttonVariants({
                        variant: 'primary',
                        size: 'lg',
                        block: true,
                    }),
                )}
            >
                <Mail />
                {t('core.auth.verify.open_gmail')}
            </a>
            <Form
                {...send.form()}
                onSuccess={() => restart()}
                className="text-center text-body text-secondary"
            >
                {({ processing }) => (
                    <>
                        {t('core.auth.verify.not_received')}{' '}
                        <button
                            type="submit"
                            disabled={processing || left > 0}
                            className="rounded-xs text-label-lg text-link outline-none hover:underline focus-visible:shadow-focus disabled:text-tertiary disabled:no-underline"
                        >
                            {t('core.auth.verify.resend')}
                            {left > 0 ? (
                                <span className="tabular">
                                    {' '}
                                    {formatClock(left)}
                                </span>
                            ) : null}
                        </button>
                    </>
                )}
            </Form>
            <p className="rounded-md bg-subtle px-3 py-2.5 text-center text-body-sm text-secondary">
                {t('core.auth.verify.spam_hint', { link: '' }).trim()}
            </p>
        </>
    );
}

VerifyEmail.layout = () => ({
    aside: {
        text: translate('core.auth.verify.other_account'),
        linkLabel: translate('core.auth.verify.logout'),
        href: logout.url(),
        method: 'post' as const,
    },
});
