import { Form, Head } from '@inertiajs/react';
import { ArrowRight, Mail, ShieldCheck, UserRound } from 'lucide-react';
import * as React from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Field, FieldError } from '@/components/ui/field';
import { Input, PasswordInput } from '@/components/ui/input';
import { t as translate, useLocale, useT } from '@/i18n';
import {
    AuthHeader,
    AuthLink,
    AuthPrompt,
    GoogleButton,
    PasswordStrength,
} from '@/layouts/auth/parts';
import { login } from '@/routes';
import { store } from '@/routes/register';

type Props = {
    passwordRules: string;
    inviteToken?: string | null;
    googleEnabled?: boolean;
};

/**
 * Sign up — Figma 01 Auth 33:24322 (+ errors 33:24737, email taken 33:24875).
 * The design has a single password field: `password_confirmation` mirrors it (Fortify requires it).
 * The mobile number field (BD +880) is sent as `phone` for the backend to pick up.
 */
export default function Register({
    passwordRules,
    inviteToken,
    googleEnabled = true,
}: Props) {
    const t = useT();
    const locale = useLocale();
    const [password, setPassword] = React.useState('');
    const [terms, setTerms] = React.useState(false);
    const [termsError, setTermsError] = React.useState(false);

    return (
        <>
            <Head title={t('core.auth.register.submit')} />
            <AuthHeader
                title={t('core.auth.register.title')}
                description={t('core.auth.register.subtitle')}
            />

            {googleEnabled ? <GoogleButton /> : null}

            <Form
                {...store.form()}
                resetOnSuccess={['password', 'password_confirmation']}
                transform={(data) => ({
                    ...data,
                    password_confirmation: data.password,
                    phone: data.phone
                        ? `+880${String(data.phone).replace(/\D/g, '').replace(/^0/, '')}`
                        : undefined,
                })}
                onBefore={() => {
                    if (!terms) {
                        setTermsError(true);

                        return false;
                    }
                }}
                className="flex flex-col gap-4"
            >
                {({ processing, errors }) => {
                    const emailTaken = Boolean(
                        errors.email &&
                        /taken|ইতিমধ্যে|already/i.test(errors.email),
                    );

                    return (
                        <>
                            {emailTaken ? (
                                <Alert
                                    type="error"
                                    title={t(
                                        'core.auth.register.email_taken_title',
                                    )}
                                    description={t(
                                        'core.auth.register.email_taken_body',
                                    )}
                                    action={
                                        <AuthLink
                                            href={login()}
                                            className="text-danger-text"
                                        >
                                            {t('core.auth.register.login')}
                                        </AuthLink>
                                    }
                                />
                            ) : null}

                            <input type="hidden" name="locale" value={locale} />
                            {inviteToken ? (
                                <input
                                    type="hidden"
                                    name="invite_token"
                                    value={inviteToken}
                                />
                            ) : null}

                            <Field
                                label={t('core.auth.name')}
                                error={errors.name}
                            >
                                <Input
                                    name="name"
                                    required
                                    autoFocus
                                    autoComplete="name"
                                    placeholder={t(
                                        'core.auth.name_placeholder',
                                    )}
                                    leadingIcon={<UserRound />}
                                />
                            </Field>

                            <Field
                                label={t('core.auth.email')}
                                error={errors.email}
                            >
                                <Input
                                    name="email"
                                    type="email"
                                    required
                                    autoComplete="email"
                                    inputMode="email"
                                    placeholder={t(
                                        'core.auth.email_placeholder',
                                    )}
                                    leadingIcon={<Mail />}
                                />
                            </Field>

                            <Field
                                label={t('core.auth.phone')}
                                hint={t('core.auth.phone_hint')}
                                error={errors.phone}
                            >
                                <Input
                                    name="phone"
                                    type="tel"
                                    inputMode="numeric"
                                    autoComplete="tel-national"
                                    placeholder={t(
                                        'core.auth.phone_placeholder',
                                    )}
                                    pattern="0?1[3-9][0-9]{2}-?[0-9]{6}"
                                    title={t('core.auth.phone_invalid')}
                                    prefix={
                                        <>
                                            <span aria-hidden>🇧🇩</span>
                                            <span lang="en">+880</span>
                                        </>
                                    }
                                />
                            </Field>

                            <Field
                                label={t('core.auth.password')}
                                error={errors.password}
                            >
                                <PasswordInput
                                    name="password"
                                    required
                                    autoComplete="new-password"
                                    passwordrules={passwordRules}
                                    placeholder={t(
                                        'core.auth.register.password_placeholder',
                                    )}
                                    leadingIcon={<ShieldCheck />}
                                    value={password}
                                    onChange={(e) =>
                                        setPassword(e.target.value)
                                    }
                                    showLabel={t('core.common.show_password')}
                                    hideLabel={t('core.common.hide_password')}
                                />
                            </Field>
                            <PasswordStrength password={password} />

                            <div className="flex flex-col gap-1">
                                <Checkbox
                                    checked={terms}
                                    onCheckedChange={(v) => {
                                        setTerms(v === true);
                                        setTermsError(false);
                                    }}
                                    aria-invalid={termsError || undefined}
                                    label={t('core.auth.register.terms', {
                                        terms: t(
                                            'core.auth.register.terms_link',
                                        ),
                                        privacy: t(
                                            'core.auth.register.privacy_link',
                                        ),
                                    })}
                                />
                                {termsError ? (
                                    <FieldError>
                                        {t('core.auth.register.terms_required')}
                                    </FieldError>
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
                                data-test="register-user-button"
                            >
                                {t('core.auth.register.submit')}
                            </Button>
                        </>
                    );
                }}
            </Form>

            <AuthPrompt
                text={t('core.auth.register.have_account')}
                linkLabel={t('core.auth.register.login')}
                href={login.url()}
            />
        </>
    );
}

Register.layout = () => ({
    aside: {
        text: translate('core.auth.register.have_account'),
        linkLabel: translate('core.auth.register.login'),
        href: login.url(),
    },
});
