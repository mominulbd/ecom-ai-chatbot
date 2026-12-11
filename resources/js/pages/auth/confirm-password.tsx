import { Form, Head } from '@inertiajs/react';
import { Lock, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { PasswordInput } from '@/components/ui/input';
import {
    index as confirmOptions,
    store as confirmStore,
} from '@/actions/Laravel/Passkeys/Http/Controllers/PasskeyConfirmationController';
import PasskeyVerify from '@/components/passkey-verify';
import { useT } from '@/i18n';
import { AuthHeader } from '@/layouts/auth/parts';
import { store } from '@/routes/password/confirm';

/** Confirm password (sudo mode) — no dedicated Figma frame; built from the 01 Auth card pattern. */
export default function ConfirmPassword() {
    const t = useT();

    return (
        <>
            <Head title={t('core.auth.confirm.title')} />
            <AuthHeader
                icon={<Lock />}
                title={t('core.auth.confirm.title')}
                description={t('core.auth.confirm.subtitle')}
            />
            <Form
                {...store.form()}
                resetOnSuccess={['password']}
                className="flex flex-col gap-4"
            >
                {({ processing, errors }) => (
                    <>
                        <Field
                            label={t('core.auth.password')}
                            error={errors.password}
                        >
                            <PasswordInput
                                name="password"
                                required
                                autoFocus
                                autoComplete="current-password"
                                leadingIcon={<ShieldCheck />}
                                showLabel={t('core.common.show_password')}
                                hideLabel={t('core.common.hide_password')}
                            />
                        </Field>
                        <Button
                            type="submit"
                            size="lg"
                            block
                            loading={processing}
                            data-test="confirm-password-button"
                        >
                            {t('core.auth.confirm.submit')}
                        </Button>
                    </>
                )}
            </Form>
            <PasskeyVerify
                compact
                routes={{ options: confirmOptions(), submit: confirmStore() }}
            />
        </>
    );
}
