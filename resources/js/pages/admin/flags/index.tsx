import { Head, router, useForm } from '@inertiajs/react';
import { Flag, MoreHorizontal, Plus, Power, Trash2 } from 'lucide-react';
import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogBody,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { IconButton } from '@/components/ui/icon-button';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { Progress } from '@/components/ui/progress';
import { SearchInput } from '@/components/ui/search-input';
import { SegmentedControl } from '@/components/ui/segmented-control';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import {
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { useAdminAccess } from '@/hooks/use-admin-access';
import { cn } from '@/lib/utils';
import { num, relative } from '@/components/workspace/admin/format';
import type { FlagItem } from '@/components/workspace/admin/types';
import { Panel, setFilter } from '@/components/workspace/admin/ui';
import { override as overrideRoute, store, update } from '@/routes/admin/flags';

type Props = {
    flags: FlagItem[];
    filters: { q?: string };
    tenants: { id: string; name: string }[];
};

function targeting(f: FlagItem): string {
    if (f.is_kill_switch) {
        return 'Global kill switch';
    }

    const parts = [
        f.rollout_percent >= 100
            ? 'All tenants'
            : f.rollout_percent === 0
              ? 'Nobody (overrides only)'
              : `${f.rollout_percent}% of tenants`,
    ];

    if (f.overrides?.length) {
        parts.push(
            `${f.overrides.length} override${f.overrides.length === 1 ? '' : 's'}`,
        );
    }

    return parts.join(' · ');
}

/** Admin console · Feature flags (Figma 36:68488). Changes apply within a minute (flag cache is flushed). */
export default function AdminFlags({ flags, filters, tenants }: Props) {
    const [q, setQ] = React.useState(filters.q ?? '');
    const [editingId, setEditingId] = React.useState<string | null>(
        flags.find((f) => !f.is_kill_switch)?.id ?? null,
    );
    const [creating, setCreating] = React.useState(false);
    const { canEdit, canEditFlag } = useAdminAccess();
    const kill = flags.filter((f) => f.is_kill_switch);
    const editing = flags.find((f) => f.id === editingId) ?? null;

    React.useEffect(() => {
        if ((filters.q ?? '') === q) {
            return;
        }

        const id = window.setTimeout(() => setFilter('q', q), 300);

        return () => window.clearTimeout(id);
    }, [q, filters.q]);

    const toggle = (f: FlagItem, enabled: boolean) =>
        router.patch(update(f.id).url, { enabled }, { preserveScroll: true });

    return (
        <>
            <Head title="Feature flags · Admin" />
            <PageHeader
                title="Feature flags"
                description="Global switches, percentage rollouts and per-tenant overrides. Every change is audited and applies within a minute."
                actions={
                    canEdit('flags') ? (
                        <Button
                            leadingIcon={<Plus />}
                            onClick={() => setCreating(true)}
                        >
                            New flag
                        </Button>
                    ) : null
                }
            />

            {kill.length ? (
                <Panel
                    title="Kill switches"
                    description="Turn a capability off for every tenant at once"
                >
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                        {kill.map((f) => (
                            <div
                                key={f.id}
                                className={cn(
                                    'flex items-start justify-between gap-3 rounded-md border p-3',
                                    f.enabled
                                        ? 'border-default bg-surface'
                                        : 'border-danger bg-danger-subtle',
                                )}
                            >
                                <span className="flex min-w-0 flex-col gap-1">
                                    <span className="truncate font-mono-id text-label text-primary">
                                        {f.key}
                                    </span>
                                    <span className="line-clamp-2 text-caption text-secondary">
                                        {f.description}
                                    </span>
                                    <span
                                        className={cn(
                                            'text-caption',
                                            f.enabled
                                                ? 'text-success-text'
                                                : 'text-danger-text',
                                        )}
                                    >
                                        {f.enabled
                                            ? 'On for everyone'
                                            : 'Killed'}
                                    </span>
                                </span>
                                <Switch
                                    checked={f.enabled}
                                    disabled={!canEditFlag(f.key)}
                                    onCheckedChange={(v) => toggle(f, v)}
                                    aria-label={`${f.key} ${f.enabled ? 'on' : 'off'}`}
                                />
                            </div>
                        ))}
                    </div>
                </Panel>
            ) : null}

            <SearchInput
                size="sm"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onClear={() => setQ('')}
                placeholder="Search flag key or description"
                containerClassName="w-full max-w-[364px]"
                aria-label="Search flags"
            />

            <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
                {flags.length === 0 ? (
                    <EmptyState
                        icon={<Flag />}
                        title="No flags found"
                        description="Create one with New flag."
                    />
                ) : (
                    <TableContainer>
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Flag</TableHead>
                                    <TableHead>Targeting</TableHead>
                                    <TableHead>Rollout</TableHead>
                                    <TableHead>On</TableHead>
                                    <TableHead>Updated</TableHead>
                                    <TableHead className="w-12">
                                        <span className="sr-only">Edit</span>
                                    </TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {flags.map((f) => (
                                    <TableRow
                                        key={f.id}
                                        selected={f.id === editingId}
                                        className="cursor-pointer"
                                        onClick={() => setEditingId(f.id)}
                                    >
                                        <TableCell>
                                            <span className="flex min-w-0 flex-col">
                                                <span className="font-mono-id text-label text-primary">
                                                    {f.key}
                                                </span>
                                                <span className="line-clamp-1 text-caption text-secondary">
                                                    {f.description}
                                                </span>
                                            </span>
                                        </TableCell>
                                        <TableCell className="text-body-sm text-secondary">
                                            {targeting(f)}
                                        </TableCell>
                                        <TableCell>
                                            {f.is_kill_switch ? (
                                                <span className="text-tertiary">
                                                    —
                                                </span>
                                            ) : (
                                                <span className="flex w-28 items-center gap-2">
                                                    <Progress
                                                        value={
                                                            f.rollout_percent
                                                        }
                                                        size="sm"
                                                        aria-label={`${f.key} rollout`}
                                                    />
                                                    <span className="text-caption text-secondary tabular">
                                                        {num(f.rollout_percent)}
                                                        %
                                                    </span>
                                                </span>
                                            )}
                                        </TableCell>
                                        <TableCell
                                            onClick={(e) => e.stopPropagation()}
                                        >
                                            <Switch
                                                size="sm"
                                                checked={f.enabled}
                                                disabled={!canEditFlag(f.key)}
                                                onCheckedChange={(v) =>
                                                    toggle(f, v)
                                                }
                                                aria-label={`${f.key} enabled`}
                                            />
                                        </TableCell>
                                        <TableCell className="text-caption whitespace-nowrap text-secondary">
                                            <span className="flex flex-col">
                                                <span>
                                                    {relative(f.updated_at)}
                                                </span>
                                                {f.updated_by ? (
                                                    <span>{f.updated_by}</span>
                                                ) : null}
                                            </span>
                                        </TableCell>
                                        <TableCell>
                                            <IconButton
                                                label={`Edit ${f.key}`}
                                                icon={<MoreHorizontal />}
                                                size="sm"
                                                onClick={() =>
                                                    setEditingId(f.id)
                                                }
                                            />
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </TableContainer>
                )}

                {editing ? (
                    <FlagEditor
                        key={`${editing.id}-${editing.updated_at}`}
                        flag={editing}
                        tenants={tenants}
                        readOnly={!canEditFlag(editing.key)}
                    />
                ) : null}
            </div>

            <CreateFlagDialog open={creating} onOpenChange={setCreating} />
        </>
    );
}

function FlagEditor({
    flag,
    tenants,
    readOnly = false,
}: {
    flag: FlagItem;
    tenants: { id: string; name: string }[];
    /** The admin's role cannot change this flag (pricing flags need Super Admin). */
    readOnly?: boolean;
}) {
    const form = useForm({
        description: flag.description ?? '',
        enabled: flag.enabled,
        rollout_percent: flag.rollout_percent,
        reason: '',
    });
    const ov = useForm<{
        workspace_id: string;
        enabled: boolean | null;
        reason: string;
    }>({ workspace_id: '', enabled: true, reason: '' });

    return (
        <Panel
            title={
                <span className="flex flex-wrap items-center gap-2">
                    Editing <span className="font-mono-id">{flag.key}</span>
                    {flag.is_kill_switch ? (
                        <Badge tone="danger" size="sm" icon={<Power />}>
                            Kill switch
                        </Badge>
                    ) : null}
                </span>
            }
        >
            <form
                className="flex flex-col gap-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.submit(update(flag.id), { preserveScroll: true });
                }}
            >
                <fieldset
                    disabled={readOnly}
                    className="flex min-w-0 flex-col gap-4"
                >
                    <Field label="Description" error={form.errors.description}>
                        <Textarea
                            rows={2}
                            value={form.data.description}
                            onChange={(e) =>
                                form.setData('description', e.target.value)
                            }
                            maxLength={500}
                        />
                    </Field>
                    <Switch
                        checked={form.data.enabled}
                        onCheckedChange={(v) => form.setData('enabled', v)}
                        label={form.data.enabled ? 'Enabled' : 'Disabled'}
                        description={
                            flag.is_kill_switch
                                ? 'Off kills the capability for every tenant'
                                : 'Master switch; overrides still apply'
                        }
                    />
                    {!flag.is_kill_switch ? (
                        <Field
                            label="Rollout"
                            hint="Tenants are bucketed by a stable hash of their id"
                            error={form.errors.rollout_percent}
                        >
                            <SegmentedControl
                                label="Rollout"
                                value={String(form.data.rollout_percent)}
                                onValueChange={(v) =>
                                    form.setData('rollout_percent', Number(v))
                                }
                                options={[0, 10, 25, 50, 100].map((p) => ({
                                    value: String(p),
                                    label: `${p}%`,
                                }))}
                            />
                        </Field>
                    ) : null}
                    <Field label="Reason (audited)" error={form.errors.reason}>
                        <Input
                            value={form.data.reason}
                            onChange={(e) =>
                                form.setData('reason', e.target.value)
                            }
                            placeholder="Why this change?"
                            maxLength={500}
                        />
                    </Field>
                </fieldset>
                {readOnly ? null : (
                    <div className="flex justify-end gap-2">
                        <Button
                            type="button"
                            variant="secondary"
                            disabled={!form.isDirty}
                            onClick={() => form.reset()}
                        >
                            Roll back
                        </Button>
                        <Button
                            type="submit"
                            loading={form.processing}
                            disabled={!form.isDirty}
                        >
                            Save
                        </Button>
                    </div>
                )}
            </form>

            <div className="flex flex-col gap-3 border-t border-subtle pt-4">
                <h3 className="text-overline text-secondary">
                    Per-tenant overrides
                </h3>
                {flag.overrides?.length ? (
                    <ul className="flex flex-col gap-2">
                        {flag.overrides.map((o) => (
                            <li
                                key={o.id}
                                className="flex items-center justify-between gap-2"
                            >
                                <span className="flex min-w-0 flex-col">
                                    <span className="truncate text-label text-primary">
                                        {o.workspace_name ?? o.workspace_id}
                                    </span>
                                    {o.reason ? (
                                        <span className="truncate text-caption text-secondary">
                                            {o.reason}
                                        </span>
                                    ) : null}
                                </span>
                                <span className="flex items-center gap-1">
                                    <Badge
                                        tone={o.enabled ? 'success' : 'neutral'}
                                        size="sm"
                                    >
                                        {o.enabled ? 'On' : 'Off'}
                                    </Badge>
                                    {readOnly ? null : (
                                        <IconButton
                                            size="sm"
                                            label={`Remove override for ${o.workspace_name ?? 'tenant'}`}
                                            icon={<Trash2 />}
                                            onClick={() =>
                                                router.put(
                                                    overrideRoute(flag.id).url,
                                                    {
                                                        workspace_id:
                                                            o.workspace_id,
                                                        enabled: null,
                                                    },
                                                    { preserveScroll: true },
                                                )
                                            }
                                        />
                                    )}
                                </span>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p className="text-body-sm text-secondary">No overrides.</p>
                )}
                {readOnly ? null : (
                    <form
                        className="flex flex-col gap-2"
                        onSubmit={(e) => {
                            e.preventDefault();
                            ov.submit(overrideRoute(flag.id), {
                                preserveScroll: true,
                                onSuccess: () => ov.reset(),
                            });
                        }}
                    >
                        <div className="flex gap-2">
                            <Select
                                value={ov.data.workspace_id || undefined}
                                onValueChange={(v) =>
                                    ov.setData('workspace_id', v)
                                }
                            >
                                <SelectTrigger
                                    size="sm"
                                    className="min-w-0 flex-1"
                                    aria-label="Tenant"
                                >
                                    <SelectValue placeholder="Choose tenant" />
                                </SelectTrigger>
                                <SelectContent>
                                    {tenants.map((t) => (
                                        <SelectItem key={t.id} value={t.id}>
                                            {t.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <Select
                                value={ov.data.enabled ? 'on' : 'off'}
                                onValueChange={(v) =>
                                    ov.setData('enabled', v === 'on')
                                }
                            >
                                <SelectTrigger
                                    size="sm"
                                    className="w-[90px]"
                                    aria-label="Override value"
                                >
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="on">On</SelectItem>
                                    <SelectItem value="off">Off</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        {ov.errors.workspace_id ? (
                            <p className="text-caption text-danger-text">
                                {ov.errors.workspace_id}
                            </p>
                        ) : null}
                        <Button
                            type="submit"
                            size="sm"
                            variant="secondary"
                            disabled={!ov.data.workspace_id}
                            loading={ov.processing}
                        >
                            Add override
                        </Button>
                    </form>
                )}
            </div>
        </Panel>
    );
}

function CreateFlagDialog({
    open,
    onOpenChange,
}: {
    open: boolean;
    onOpenChange: (o: boolean) => void;
}) {
    const form = useForm({
        key: '',
        description: '',
        enabled: false,
        rollout_percent: 0,
        is_kill_switch: false,
    });

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent size="sm" lang="en">
                <form
                    className="flex min-h-0 flex-col"
                    onSubmit={(e) => {
                        e.preventDefault();
                        form.submit(store(), {
                            onSuccess: () => {
                                form.reset();
                                onOpenChange(false);
                            },
                        });
                    }}
                >
                    <DialogHeader>
                        <DialogTitle>New feature flag</DialogTitle>
                        <DialogDescription className="text-body-sm">
                            Starts disabled at 0% unless you change it.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogBody className="flex flex-col gap-4">
                        <Field
                            label="Key"
                            hint="Lowercase, dot-separated, e.g. inbox.bulk_reply"
                            error={form.errors.key}
                        >
                            <Input
                                value={form.data.key}
                                onChange={(e) =>
                                    form.setData('key', e.target.value)
                                }
                                className="font-mono-id"
                                required
                            />
                        </Field>
                        <Field
                            label="Description"
                            error={form.errors.description}
                        >
                            <Textarea
                                rows={2}
                                value={form.data.description}
                                onChange={(e) =>
                                    form.setData('description', e.target.value)
                                }
                            />
                        </Field>
                        <Switch
                            checked={form.data.is_kill_switch}
                            onCheckedChange={(v) =>
                                form.setData('is_kill_switch', v)
                            }
                            label="Kill switch"
                            description="A global on/off for a whole capability"
                        />
                    </DialogBody>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={() => onOpenChange(false)}
                        >
                            Cancel
                        </Button>
                        <Button type="submit" loading={form.processing}>
                            Create flag
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
