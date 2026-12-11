import { Form, Head } from '@inertiajs/react';
import { ArrowLeft, Info, Mail, Send } from 'lucide-react';
import * as React from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { t as translate, useT } from '@/i18n';
import { formatClock, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { AuthHeader, AuthLink, useCountdown } from '@/layouts/auth/parts';
import { login } from '@/routes';
import { email as sendResetLink } from '@/routes/password';

/** Forgot password — Figma 01 Auth 33:62734 (form) and 33:63003 (link sent). */
export default function ForgotPassword({ status }: { status?: string }) {
    const t = useT();
    const [email, setEmail] = React.useState('');
    const [sentTo, setSentTo] = React.useState<string | null>(null);
    const { left, restart } = useCountdown(60);
    const sent = sentTo !== null || Boolean(status);

    return (
        <>
            <Head title={t('core.auth.forgot.title')} />
            {sent ? (
                <>
                    <AuthHeader
                        icon={<Send />}
                        tone="success"
                        title={t('core.auth.forgot.sent_title')}
                        description={
                            sentTo
                                ? t('core.auth.forgot.sent_body', {
                                      email: sentTo,
                                  })
                                : t('core.auth.forgot.sent_body_generic')
                        }
                    />
                    <ol className="flex flex-col gap-3 rounded-lg bg-subtle p-4">
                        {(['step_1', 'step_2', 'step_3'] as const).map(
                            (k, i) => (
                                <li
                                    key={k}
                                    className="flex items-center gap-3 text-body text-primary"
                                >
                                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-subtle text-label-sm text-brand-text tabular">
                                        {formatNumber(i + 1)}
                                    </span>
                                    {t(`core.auth.forgot.${k}`)}
                                </li>
                            ),
                        )}
                    </ol>
                    <a
                        href="https://mail.google.com"
                        target="_blank"
                        rel="noreferrer"
                        className={cn(
                            buttonVariants({
                                variant: 'secondary',
                                size: 'lg',
                                block: true,
                            }),
                        )}
                    >
                        <Mail />
                        {t('core.auth.forgot.open_gmail')}
                    </a>
                    {sentTo ? (
                        <Form
                            {...sendResetLink.form()}
                            onSuccess={() => restart()}
                            options={{ preserveState: true }}
                            className="text-center text-body text-secondary"
                        >
                            {({ processing }) => (
                                <>
                                    <input
                                        type="hidden"
                                        name="email"
                                        value={sentTo}
                                    />
                                    {t('core.auth.forgot.not_received')}{' '}
                                    <button
                                        type="submit"
                                        disabled={processing || left > 0}
                                        className="rounded-xs text-label-lg text-link outline-none hover:underline focus-visible:shadow-focus disabled:text-tertiary disabled:no-underline"
                                    >
                                        {t('core.auth.forgot.resend')}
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
                    ) : null}
                    <BackToLogin />
                </>
            ) : (
                <>
                    <AuthHeader
                        title={t('core.auth.forgot.title')}
                        description={t('core.auth.forgot.subtitle')}
                    />
                    <Form
                        {...sendResetLink.form()}
                        options={{ preserveState: true }}
                        onSuccess={() => {
                            setSentTo(email);
                            restart();
                        }}
                        className="flex flex-col gap-4"
                    >
                        {({ processing, errors }) => (
                            <>
                                <Field
                                    label={t('core.auth.email')}
                                    error={errors.email}
                                >
                                    <Input
                                        name="email"
                                        type="email"
                                        required
                                        autoFocus
                                        autoComplete="email"
                                        inputMode="email"
                                        value={email}
                                        onChange={(e) =>
                                            setEmail(e.target.value)
                                        }
                                        placeholder={t(
                                            'core.auth.email_placeholder',
                                        )}
                                        leadingIcon={<Mail />}
                                    />
                                </Field>
                                <div className="flex items-start gap-2 rounded-md bg-info-subtle px-3 py-2.5 text-body-sm text-secondary">
                                    <Info
                                        className="mt-0.5 size-4 shrink-0 text-info"
                                        aria-hidden
                                    />
                                    <span>
                                        {t('core.auth.forgot.google_note')}
                                    </span>
                                </div>
                                <Button
                                    type="submit"
                                    size="lg"
                                    block
                                    loading={processing}
                                    data-test="email-password-reset-link-button"
                                >
                                    {t('core.auth.forgot.submit')}
                                </Button>
                            </>
                        )}
                    </Form>
                    <BackToLogin />
                </>
            )}
        </>
    );
}

function BackToLogin() {
    const t = useT();

    return (
        <AuthLink
            href={login()}
            className="inline-flex items-center justify-center gap-1.5 self-center"
        >
            <ArrowLeft className="size-4 rtl:-scale-x-100" aria-hidden />
            {t('core.auth.forgot.back')}
        </AuthLink>
    );
}

ForgotPassword.layout = () => ({
    aside: {
        text: translate('core.auth.forgot.remembered'),
        linkLabel: translate('core.auth.forgot.login'),
        href: login.url(),
    },
});
