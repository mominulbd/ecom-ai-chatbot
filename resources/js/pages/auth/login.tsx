import { Form, Head, usePage } from '@inertiajs/react';
import { ArrowRight, ShieldCheck, UserRound } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Field } from '@/components/ui/field';
import { Input, PasswordInput } from '@/components/ui/input';
import PasskeyVerify from '@/components/passkey-verify';
import { t as translate, useT } from '@/i18n';
import {
    AuthHeader,
    AuthLink,
    AuthPrompt,
    GoogleButton,
} from '@/layouts/auth/parts';
import { register } from '@/routes';
import { store } from '@/routes/login';
import { request } from '@/routes/password';

type Props = {
    status?: string;
    canResetPassword: boolean;
};

/** Sign in — Figma 01 Auth 33:46859 (Light BN), 33:47099 (EN), 33:47446 (wrong password), 33:47571 (locked). */
export default function Login({ status, canResetPassword }: Props) {
    const t = useT();
    const { errors: pageErrors } = usePage().props as {
        errors?: Record<string, string>;
    };
    const throttled = Boolean(
        pageErrors?.email && /too many|অনেকবার|throttle/i.test(pageErrors.email),
    );

    return (
        <>
            <Head title={t('core.auth.login.submit')} />
            <AuthHeader
                title={t('core.auth.login.title')}
                description={t('core.auth.login.subtitle')}
            />

            {status ? <Alert type="success" title={status} /> : null}

            <GoogleButton />

            <Form
                {...store.form()}
                resetOnSuccess={['password']}
                className="flex flex-col gap-4"
            >
                {({ processing, errors }) => {
                    const failed = Boolean(errors.email) && !throttled;

                    return (
                        <>
                            {throttled ? (
                                <Alert
                                    type="error"
                                    title={t('core.auth.login.locked_title')}
                                    description={errors.email}
                                    action={
                                        canResetPassword ? (
                                            <AuthLink
                                                href={request()}
                                                className="text-danger-text"
                                            >
                                                {t(
                                                    'core.auth.login.reset_password',
                                                )}
                                            </AuthLink>
                                        ) : undefined
                                    }
                                />
                            ) : failed ? (
                                <Alert
                                    type="error"
                                    title={t('core.auth.login.failed_title')}
                                    description={t(
                                        'core.auth.login.failed_body',
                                    )}
                                />
                            ) : null}

                            <Field label={t('core.auth.email')} reserveMessage>
                                <Input
                                    name="email"
                                    type="email"
                                    required
                                    autoFocus
                                    autoComplete="email username"
                                    inputMode="email"
                                    placeholder={t(
                                        'core.auth.email_placeholder',
                                    )}
                                    leadingIcon={<UserRound />}
                                    invalid={failed || throttled}
                                />
                            </Field>

                            <Field
                                label={t('core.auth.password')}
                                error={errors.password}
                                reserveMessage
                            >
                                <PasswordInput
                                    name="password"
                                    required
                                    autoComplete="current-password"
                                    placeholder={t(
                                        'core.auth.password_placeholder',
                                    )}
                                    leadingIcon={<ShieldCheck />}
                                    showLabel={t('core.common.show_password')}
                                    hideLabel={t('core.common.hide_password')}
                                    invalid={failed}
                                />
                            </Field>

                            <div className="flex items-center justify-between gap-3">
                                <Checkbox
                                    name="remember"
                                    value="1"
                                    label={t('core.auth.login.remember')}
                                />
                                {canResetPassword ? (
                                    <AuthLink href={request()}>
                                        {t('core.auth.login.forgot')}
                                    </AuthLink>
                                ) : null}
                            </div>

                            <Button
                                type="submit"
                                size="lg"
                                block
                                loading={processing}
                                trailingIcon={
                                    <ArrowRight className="rtl:-scale-x-100" />
                                }
                                data-test="login-button"
                            >
                                {t('core.auth.login.submit')}
                            </Button>
                        </>
                    );
                }}
            </Form>

            <AuthPrompt
                text={t('core.auth.login.new_here')}
                linkLabel={t('core.auth.login.create_account')}
                href={register.url()}
            />
            <PasskeyVerify compact label={t('core.auth.login.passkey')} />
        </>
    );
}

Login.layout = () => ({
    aside: {
        text: translate('core.auth.login.new_here'),
        linkLabel: translate('core.auth.login.create_account'),
        href: register.url(),
    },
});
