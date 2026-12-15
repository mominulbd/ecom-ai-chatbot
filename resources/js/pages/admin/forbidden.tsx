import { Head, Link } from '@inertiajs/react';
import { ArrowLeft, ChevronRight, LayoutGrid } from 'lucide-react';
import {
    AccessLevelChip,
    PermissionLocked,
} from '@/components/admin/permission-locked';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { toast } from '@/components/ui/toaster';
import { Panel } from '@/components/workspace/admin/ui';
import type { AdminAccessLevel } from '@/hooks/use-admin-access';
import { useT } from '@/i18n';
import { overview } from '@/routes/admin';

type Props = {
    module: string | null;
    module_label: string | null;
    level: AdminAccessLevel;
    current_level: AdminAccessLevel;
    role: string | null;
    role_label: string | null;
    allowed_roles: string[];
    accessible: {
        module: string;
        label: string;
        level: AdminAccessLevel;
        href: string | null;
    }[];
};

/**
 * Admin console · permission denied (403). Rendered by EnsureAdminPermission when the admin's role lacks
 * the module level. Pattern: Figma 19 "Overview / Permission denied (Support role)" 33:50023.
 */
export default function AdminForbidden({
    module_label,
    level,
    current_level,
    role_label,
    allowed_roles,
    accessible,
}: Props) {
    const t = useT();
    const roles = joinRoles(allowed_roles, t('admin_access.forbidden.or'));
    const role = role_label ?? t('admin_access.forbidden.no_role');
    const title = module_label
        ? current_level === 'none' || level === 'view'
            ? t('admin_access.forbidden.locked_title', {
                  module: module_label,
              })
            : t('admin_access.forbidden.locked_title_edit', {
                  module: module_label,
              })
        : t('admin_access.forbidden.locked_title_generic');
    const description = module_label
        ? t('admin_access.forbidden.locked_body', {
              module: module_label,
              roles,
              role,
          })
        : t('admin_access.forbidden.locked_body_generic', { roles, role });

    return (
        <>
            <Head title={`${t('admin_access.forbidden.meta_title')} · Admin`} />
            <PageHeader
                title={
                    module_label ?? t('admin_access.forbidden.title_fallback')
                }
            />

            <PermissionLocked
                title={title}
                description={description}
                actionLabel={t('admin_access.forbidden.request_access')}
                onAction={() =>
                    toast.info(t('admin_access.forbidden.request_access_toast'))
                }
            />

            <Panel
                title={t('admin_access.forbidden.your_access')}
                description={t('admin_access.forbidden.your_access_hint', {
                    role,
                })}
                action={
                    <Button
                        asChild
                        variant="ghost"
                        size="sm"
                        leadingIcon={<ArrowLeft />}
                    >
                        <Link href={overview().url}>
                            {t('admin_access.forbidden.back')}
                        </Link>
                    </Button>
                }
            >
                {accessible.length === 0 ? (
                    <EmptyState
                        size="sm"
                        icon={<LayoutGrid />}
                        title={t('admin_access.forbidden.empty_access')}
                    />
                ) : (
                    <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                        {accessible.map((m) => {
                            const body = (
                                <>
                                    <span className="min-w-0 flex-1 truncate text-label text-primary">
                                        {m.label}
                                    </span>
                                    <AccessLevelChip
                                        level={m.level}
                                        label={t(
                                            `admin_access.forbidden.levels.${m.level}`,
                                        )}
                                    />
                                    {m.href ? (
                                        <ChevronRight
                                            aria-hidden
                                            className="size-4 shrink-0 text-tertiary"
                                        />
                                    ) : null}
                                </>
                            );
                            const cls =
                                'flex h-12 items-center gap-2 rounded-md border border-default bg-surface px-3';

                            return (
                                <li key={m.module}>
                                    {m.href ? (
                                        <Link
                                            href={m.href}
                                            className={`${cls} outline-none hover:bg-hover focus-visible:shadow-focus`}
                                        >
                                            {body}
                                        </Link>
                                    ) : (
                                        <div className={cls}>{body}</div>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                )}
            </Panel>
        </>
    );
}

/** "Billing / Finance or Super Admin" style list. */
function joinRoles(roles: string[], or: string): string {
    if (roles.length <= 1) {
        return roles[0] ?? '';
    }

    return `${roles.slice(0, -1).join(', ')} ${or} ${roles[roles.length - 1]}`;
}
