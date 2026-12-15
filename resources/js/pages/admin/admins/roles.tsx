import { Head, Link } from '@inertiajs/react';
import { Info, Lock, ShieldCheck, Sparkles, Users } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';
import {
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import {
    type Level,
    LevelChip,
} from '@/components/workspace/admin/admin-users';
import { num } from '@/components/workspace/admin/format';
import { Panel } from '@/components/workspace/admin/ui';
import { index as adminsIndex } from '@/routes/admin/admins';

type Props = {
    matrix: {
        source: 'config' | 'default';
        roles: { key: string; label: string }[];
        modules: {
            key: string;
            label: string;
            levels: Record<string, Level>;
        }[];
        sensitive: { action: string; rule: string }[];
    };
    counts: Record<string, number>;
};

/**
 * Admin console · Roles & permissions (Figma 40:32259). Read-only view of config/admin_permissions.php:
 * module × role, levels None · View · Edit · Approve. The permission middleware enforces the same matrix.
 */
export default function AdminRoles({ matrix, counts }: Props) {
    const engineerFlags = matrix.modules.find((m) => m.key === 'flags')?.levels
        .engineer;

    return (
        <>
            <Head title="Roles & permissions · Admin" />
            <PageHeader
                title="Roles & permissions"
                meta={
                    <Badge tone="neutral" size="sm" icon={<Lock />}>
                        Read-only
                    </Badge>
                }
                description="Module × role. Levels: None · View · Edit · Approve. Sensitive actions always need a reason; some need two-person approval."
                actions={
                    <Button asChild variant="secondary" leadingIcon={<Users />}>
                        <Link href={adminsIndex().url}>Admin users</Link>
                    </Button>
                }
            />

            {matrix.source === 'default' ? (
                <div className="flex items-start gap-3 rounded-lg bg-warning-subtle p-4">
                    <Info
                        className="mt-0.5 size-5 shrink-0 text-warning-text"
                        aria-hidden
                    />
                    <p className="text-body-sm text-primary">
                        The permission config was not found, so this shows the
                        spec defaults (§6.2). Access checks use the deployed
                        config.
                    </p>
                </div>
            ) : null}

            <TableContainer>
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead className="min-w-[220px]">
                                Module
                            </TableHead>
                            {matrix.roles.map((r) => (
                                <TableHead
                                    key={r.key}
                                    className="text-center whitespace-nowrap"
                                >
                                    <span className="flex flex-col items-center">
                                        <span>{r.label}</span>
                                        <span className="text-caption font-normal text-tertiary tabular">
                                            {num(counts[r.key] ?? 0)}{' '}
                                            {(counts[r.key] ?? 0) === 1
                                                ? 'admin'
                                                : 'admins'}
                                        </span>
                                    </span>
                                </TableHead>
                            ))}
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {matrix.modules.map((m) => (
                            <TableRow key={m.key} className="h-[37px]">
                                <TableCell className="text-body-sm text-primary">
                                    {m.label}
                                </TableCell>
                                {matrix.roles.map((r) => (
                                    <TableCell
                                        key={r.key}
                                        className="text-center"
                                    >
                                        <LevelChip
                                            level={m.levels[r.key] ?? 'none'}
                                        />
                                    </TableCell>
                                ))}
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </TableContainer>

            <div className="grid gap-6 lg:grid-cols-2">
                <Panel
                    title="Sensitive actions"
                    description="Always require a reason and are written to the audit log"
                >
                    <ul className="flex flex-col gap-3">
                        {matrix.sensitive.map((s) => (
                            <li
                                key={s.action}
                                className="flex items-start justify-between gap-4"
                            >
                                <span className="flex items-center gap-2 text-body-sm text-primary">
                                    <ShieldCheck
                                        className="size-4 shrink-0 text-brand"
                                        aria-hidden
                                    />
                                    {s.action}
                                </span>
                                <span className="text-end text-caption text-secondary">
                                    {s.rule}
                                </span>
                            </li>
                        ))}
                    </ul>
                </Panel>

                <div className="flex flex-col gap-4 self-start">
                    <div className="flex items-start gap-3 rounded-lg bg-info-subtle p-4">
                        <Info
                            className="mt-0.5 size-5 shrink-0 text-info-text"
                            aria-hidden
                        />
                        <div className="flex flex-col gap-1">
                            <p className="text-label-lg text-primary">
                                How levels are enforced
                            </p>
                            <p className="text-body-sm text-secondary">
                                Opening a page needs View; any change needs
                                Edit; Approve is for two-person and Super Admin
                                only actions. Giving Support “Edit” on
                                Impersonation allows read-only sessions only.
                            </p>
                        </div>
                    </div>
                    {engineerFlags === 'edit' || engineerFlags === 'approve' ? (
                        <div className="flex items-start gap-3 rounded-lg bg-accent-subtle p-4">
                            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-surface text-accent">
                                <Sparkles className="size-4" aria-hidden />
                            </span>
                            <div className="flex flex-col gap-1">
                                <p className="text-label-lg text-accent-text">
                                    Least-privilege check
                                </p>
                                <p className="text-body-sm text-primary">
                                    Engineer has Edit on Feature flags. Pricing
                                    flags still need Super Admin approval, as in
                                    the spec.
                                </p>
                            </div>
                        </div>
                    ) : null}
                </div>
            </div>
        </>
    );
}

AdminRoles.layout = {
    breadcrumbs: [
        { label: 'Admin users & roles', href: adminsIndex().url },
        { label: 'Roles' },
    ],
};
