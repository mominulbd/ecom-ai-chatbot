import { Form, Head, usePage } from '@inertiajs/react';
import { REGEXP_ONLY_DIGITS } from 'input-otp';
import { KeyRound, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, FieldError } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
    InputOTP,
    InputOTPGroup,
    InputOTPSeparator,
    InputOTPSlot,
} from '@/components/ui/input-otp';
import { OTP_MAX_LENGTH } from '@/hooks/use-two-factor-auth';
import { t as translate, useT } from '@/i18n';
import { AuthHeader } from '@/layouts/auth/parts';
import { logout } from '@/routes';
import { store } from '@/routes/two-factor/login';

/** 2FA challenge — Figma 01 Auth 33:72479 (code), 33:72728 (wrong code), 33:72774 (recovery code). */
export default function TwoFactorChallenge() {
    const t = useT();
    const [recovery, setRecovery] = useState(false);
    const [code, setCode] = useState('');
    const email = (usePage().props as { email?: string }).email;

    return (
        <>
            <Head
                title={
                    recovery
                        ? t('core.auth.two_factor.recovery_title')
                        : t('core.auth.two_factor.title')
                }
            />
            <AuthHeader
                icon={recovery ? <KeyRound /> : <ShieldCheck />}
                tone="danger"
                title={
                    recovery
                        ? t('core.auth.two_factor.recovery_title')
                        : t('core.auth.two_factor.title')
                }
                description={
                    recovery
                        ? t('core.auth.two_factor.recovery_subtitle')
                        : email
                          ? t('core.auth.two_factor.subtitle', { email })
                          : t('core.auth.two_factor.subtitle_generic')
                }
            />
            <Form
                {...store.form()}
                data-two-factor
                resetOnError
                resetOnSuccess={!recovery}
                className="flex flex-col gap-4"
            >
                {({ errors, processing, clearErrors }) => (
                    <>
                        {recovery ? (
                            <Field
                                label={t('core.auth.two_factor.recovery_code')}
                                error={errors.recovery_code}
                            >
                                <Input
                                    name="recovery_code"
                                    required
                                    autoFocus
                                    autoComplete="one-time-code"
                                    className="font-mono"
                                    placeholder="abcd-efgh-ijkl"
                                />
                            </Field>
                        ) : (
                            <div className="flex flex-col items-center gap-2">
                                <InputOTP
                                    name="code"
                                    maxLength={OTP_MAX_LENGTH}
                                    value={code}
                                    onChange={setCode}
                                    onComplete={(value: string) => {
                                        const form =
                                            document.querySelector<HTMLFormElement>(
                                                'form[data-two-factor]',
                                            );

                                        if (value.length === OTP_MAX_LENGTH) {
                                            form?.requestSubmit();
                                        }
                                    }}
                                    disabled={processing}
                                    pattern={REGEXP_ONLY_DIGITS}
                                    invalid={Boolean(errors.code)}
                                    aria-label={t('core.auth.two_factor.code')}
                                    autoFocus
                                >
                                    <InputOTPGroup>
                                        <InputOTPSlot index={0} />
                                        <InputOTPSlot index={1} />
                                        <InputOTPSlot index={2} />
                                    </InputOTPGroup>
                                    <InputOTPSeparator />
                                    <InputOTPGroup>
                                        <InputOTPSlot index={3} />
                                        <InputOTPSlot index={4} />
                                        <InputOTPSlot index={5} />
                                    </InputOTPGroup>
                                </InputOTP>
                                {errors.code ? (
                                    <FieldError className="text-center">
                                        {t('core.auth.two_factor.invalid')}
                                    </FieldError>
                                ) : null}
                            </div>
                        )}
                        <Button
                            type="submit"
                            size="lg"
                            block
                            loading={processing}
                        >
                            {t('core.auth.two_factor.submit')}
                        </Button>
                        <div className="rounded-md bg-subtle px-3 py-2.5 text-center text-body-sm text-secondary">
                            {recovery ? null : (
                                <>{t('core.auth.two_factor.no_phone')} </>
                            )}
                            <button
                                type="button"
                                onClick={() => {
                                    setRecovery(!recovery);
                                    setCode('');
                                    clearErrors();
                                }}
                                className="rounded-xs text-label text-link outline-none hover:underline focus-visible:shadow-focus"
                            >
                                {recovery
                                    ? t('core.auth.two_factor.use_code')
                                    : t('core.auth.two_factor.use_recovery')}
                            </button>
                        </div>
                    </>
                )}
            </Form>
        </>
    );
}

TwoFactorChallenge.layout = () => ({
    aside: {
        text: translate('core.auth.two_factor.wrong_account'),
        linkLabel: translate('core.auth.two_factor.logout'),
        href: logout.url(),
        method: 'post' as const,
    },
});
