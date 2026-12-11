import { Form, Head } from '@inertiajs/react';
import { ShieldCheck } from 'lucide-react';
import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Field, FieldHint } from '@/components/ui/field';
import { PasswordInput } from '@/components/ui/input';
import { useT } from '@/i18n';
import { AuthHeader, PasswordStrength } from '@/layouts/auth/parts';
import { update } from '@/routes/password';

type Props = {
    token: string;
    email: string;
    passwordRules: string;
};

/** Reset password — Figma 01 Auth 33:63080 (+ invalid link 33:63149, success 33:63205). */
export default function ResetPassword({ token, email, passwordRules }: Props) {
    const t = useT();
    const [password, setPassword] = React.useState('');
    const [confirm, setConfirm] = React.useState('');
    const matches = confirm.length > 0 && confirm === password;
    const mismatch =
        confirm.length > 0 &&
        !password.startsWith(confirm) &&
        confirm !== password;

    return (
        <>
            <Head title={t('core.auth.reset.title')} />
            <AuthHeader
                title={t('core.auth.reset.title')}
                description={t('core.auth.reset.subtitle', { email })}
            />
            <Form
                {...update.form()}
                transform={(data) => ({ ...data, token, email })}
                resetOnSuccess={['password', 'password_confirmation']}
                className="flex flex-col gap-4"
            >
                {({ processing, errors }) => (
                    <>
                        {errors.email ? (
                            <p className="rounded-md bg-danger-subtle px-3 py-2 text-body-sm text-danger-text">
                                {errors.email}
                            </p>
                        ) : null}
                        <Field
                            label={t('core.auth.reset.password')}
                            error={errors.password}
                        >
                            <PasswordInput
                                name="password"
                                required
                                autoFocus
                                autoComplete="new-password"
                                passwordrules={passwordRules}
                                leadingIcon={<ShieldCheck />}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                showLabel={t('core.common.show_password')}
                                hideLabel={t('core.common.hide_password')}
                            />
                        </Field>
                        <PasswordStrength password={password} />
                        <Field
                            label={t('core.auth.reset.confirm')}
                            error={
                                errors.password_confirmation ??
                                (mismatch
                                    ? t('core.auth.reset.mismatch')
                                    : undefined)
                            }
                        >
                            <PasswordInput
                                name="password_confirmation"
                                required
                                autoComplete="new-password"
                                leadingIcon={<ShieldCheck />}
                                value={confirm}
                                onChange={(e) => setConfirm(e.target.value)}
                                showLabel={t('core.common.show_password')}
                                hideLabel={t('core.common.hide_password')}
                            />
                        </Field>
                        {matches ? (
                            <FieldHint className="-mt-3 text-success-text">
                                {t('core.auth.reset.match')}
                            </FieldHint>
                        ) : null}
                        <Checkbox
                            name="logout_other_devices"
                            value="1"
                            defaultChecked
                            label={t('core.auth.reset.logout_others')}
                        />
                        <Button
                            type="submit"
                            size="lg"
                            block
                            loading={processing}
                            data-test="reset-password-button"
                        >
                            {t('core.auth.reset.submit')}
                        </Button>
                    </>
                )}
            </Form>
        </>
    );
}
