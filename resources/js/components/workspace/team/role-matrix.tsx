import { Check, Minus } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import {
    Card,
    CardDescription,
    CardHeader,
    CardTitle,
    CardTitles,
} from '@/components/ui/card';
import {
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { useT } from '@/i18n';

const ROLES = ['owner', 'admin', 'agent'] as const;

/** Which permission each system role has (mirrors MemberRole + TeamRules on the server). */
const MATRIX: Record<string, Record<(typeof ROLES)[number], boolean>> = {
    inbox: { owner: true, admin: true, agent: true },
    orders: { owner: true, admin: true, agent: true },
    customers: { owner: true, admin: true, agent: true },
    products: { owner: true, admin: true, agent: false },
    ai: { owner: true, admin: true, agent: false },
    channels: { owner: true, admin: true, agent: false },
    team: { owner: true, admin: true, agent: false },
    settings: { owner: true, admin: true, agent: false },
    billing: { owner: true, admin: false, agent: false },
    delete: { owner: true, admin: false, agent: false },
};

/** Roles & permissions tab — Figma 13 Team · Roles & permissions (33:57690), system roles only (custom = Phase 2). */
export function RoleMatrix() {
    const t = useT();

    return (
        <div className="flex flex-col gap-6">
            <div className="grid gap-4 md:grid-cols-3">
                {ROLES.map((role) => (
                    <Card key={role} className="flex flex-col gap-2 p-5">
                        <Badge
                            tone={
                                role === 'owner'
                                    ? 'brand'
                                    : role === 'admin'
                                      ? 'info'
                                      : 'neutral'
                            }
                            className="w-fit"
                        >
                            {t(`workspace.team.roles.${role}`)}
                        </Badge>
                        <p className="text-body-sm text-secondary">
                            {t(`workspace.team.role_descriptions.${role}`)}
                        </p>
                    </Card>
                ))}
            </div>
            <Card className="overflow-hidden p-0">
                <CardHeader className="p-5">
                    <CardTitles>
                        <CardTitle>
                            {t('workspace.team.permissions.title')}
                        </CardTitle>
                        <CardDescription>
                            {t('workspace.team.permissions.description')}
                        </CardDescription>
                    </CardTitles>
                </CardHeader>
                <TableContainer className="rounded-none border-x-0 border-b-0">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>
                                    {t('workspace.team.permissions.feature')}
                                </TableHead>
                                {ROLES.map((role) => (
                                    <TableHead key={role} align="center">
                                        {t(`workspace.team.roles.${role}`)}
                                    </TableHead>
                                ))}
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {Object.entries(MATRIX).map(([key, roles]) => (
                                <TableRow key={key}>
                                    <TableCell>
                                        {t(
                                            `workspace.team.permissions.items.${key}`,
                                        )}
                                    </TableCell>
                                    {ROLES.map((role) => (
                                        <TableCell key={role} align="center">
                                            {roles[role] ? (
                                                <Check
                                                    className="mx-auto size-4 text-success-text"
                                                    aria-label="✓"
                                                />
                                            ) : (
                                                <Minus
                                                    className="mx-auto size-4 text-tertiary"
                                                    aria-label="—"
                                                />
                                            )}
                                        </TableCell>
                                    ))}
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </TableContainer>
            </Card>
        </div>
    );
}
