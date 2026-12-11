import type { InertiaLinkProps } from '@inertiajs/react';
import type { ReactNode } from 'react';

export type { FlashToast } from './shared';

/** Breadcrumb entry for the top bar. `label` is shown as-is; prefer passing translated text. */
export type BreadcrumbItem = {
    label: ReactNode;
    href?: NonNullable<InertiaLinkProps['href']>;
};
