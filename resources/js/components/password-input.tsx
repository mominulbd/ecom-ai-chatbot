import type { ComponentProps } from 'react';
import { PasswordInput as KitPasswordInput } from '@/components/ui/input';
import { useT } from '@/i18n';

/** Starter compatibility wrapper around the UI kit PasswordInput. */
export default function PasswordInput(
    props: Omit<
        ComponentProps<typeof KitPasswordInput>,
        'showLabel' | 'hideLabel'
    >,
) {
    const t = useT();

    return (
        <KitPasswordInput
            showLabel={t('core.common.show_password')}
            hideLabel={t('core.common.hide_password')}
            {...props}
        />
    );
}
