import type { UrlMethodPair } from '@inertiajs/core';
import { router } from '@inertiajs/react';
import { usePasskeyVerify } from '@laravel/passkeys/react';
import { KeyRound } from 'lucide-react';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { OrDivider } from '@/components/ui/separator';

type Props = {
    routes?: {
        options: UrlMethodPair;
        submit: UrlMethodPair;
    };
    label?: string;
    loadingLabel?: string;
    separator?: string;
    /** Small ghost button without the divider (used under the sign-in form). */
    compact?: boolean;
};

export default function PasskeyVerify({
    routes,
    label,
    loadingLabel,
    separator,
    compact = false,
}: Props = {}) {
    const { verify, isLoading, error, isSupported } = usePasskeyVerify({
        ...(routes && {
            routes: {
                options: routes.options.url,
                submit: routes.submit.url,
            },
        }),
        onSuccess: (response) => {
            router.visit(response.redirect ?? '/dashboard');
        },
    });

    if (!isSupported) {
        return null;
    }

    const button = (
        <Button
            type="button"
            variant={compact ? 'ghost' : 'secondary'}
            size={compact ? 'sm' : 'md'}
            block={!compact}
            className={compact ? 'self-center text-secondary' : undefined}
            onClick={verify}
            loading={isLoading}
            leadingIcon={<KeyRound />}
        >
            {isLoading
                ? (loadingLabel ?? 'Authenticating...')
                : (label ?? 'Sign in with a passkey')}
        </Button>
    );

    if (compact) {
        return (
            <div className="flex flex-col items-center gap-1">
                {button}
                {error ? (
                    <InputError message={error} className="text-center" />
                ) : null}
            </div>
        );
    }

    return (
        <>
            <div className="grid gap-2">
                {button}
                {error ? (
                    <InputError message={error} className="text-center" />
                ) : null}
            </div>
            <OrDivider>{separator ?? 'Or continue with email'}</OrDivider>
        </>
    );
}
